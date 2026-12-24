"""
服务端日历工具：查询与写（创建/修改/删除；删除经 AskUser 确认证据校验）
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, ToolChunk

from events.calendar import CALENDAR_CHANGED_EVENT

from adapters.calendar import (
    create_calendar_entry,
    delete_calendar_entry,
    fetch_calendar_entries,
    get_calendar_entry,
    update_calendar_entry,
)
from adapters.next_client import InternalApiError
from tool.delete_guard import (
    PENDING_INTENT_KEY,
    DeleteTarget,
    build_delete_confirmation_questions,
    build_pending_intent,
    check_delete_evidence,
    record_delete_audit,
    resolve_reply_agent_name,
)

logger = logging.getLogger(__name__)


def create_calendar_query_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建日历查询工具（凭据经会话闭包注入，只读放行，入参 schema
    对齐统一接口周锚契约；内嵌闭包使 schema 仅含 week）。"""

    async def get_calendar_entries(week: str) -> ToolChunk:
        """查询用户指定周（周一为锚）的日历条目列表。

        Args:
            week: 该周周一的日期，格式 "YYYY-MM-DD"。
        """
        try:
            entries = await fetch_calendar_entries(week, credential.get("cookie", ""))
        except ValueError:
            return ToolChunk(
                content=[
                    TextBlock(text="week 必须为合法日期（YYYY-MM-DD）且确为周一。"),
                ],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            return ToolChunk(
                content=[TextBlock(text=f"日历查询失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        return ToolChunk(
            content=[TextBlock(text=json.dumps(entries, ensure_ascii=False))],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        get_calendar_entries,
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读日历查询，无需确认。",
        ),
    )


def create_calendar_create_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建日历条目工具（日程CRUD工具组成员；经统一接口写并回执
    变更摘要）。"""

    async def create_calendar_entry_tool(
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """为用户创建一条日历条目;字段口径与页面表单一致(标题必填、
        时间可空,起止为完整日期时间可跨日)。

        Args:
            date: 条目所属日期,格式 "YYYY-MM-DD";带时间条目以开始日期为准。
            title: 事项标题(必填,不超过 50 字)。
            startTime: 开始时间 "YYYY-MM-DDTHH:MM",可空;与 endTime 同空或同非空。
            endTime: 结束时间 "YYYY-MM-DDTHH:MM",可空且须晚于开始时间。
        """
        try:
            entries = await create_calendar_entry(
                {
                    "date": date,
                    "title": title,
                    "content": None,
                    "startTime": startTime,
                    "endTime": endTime,
                },
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日历创建失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日历创建失败 user_id=%s code=%s title=%s",
                credential.get("user_id", ""),
                error.code,
                title,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历创建失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        entry_id = ""
        if entries and isinstance(entries[0], dict):
            entry_id = str(entries[0].get("id", ""))
        if not entry_id:
            return ToolChunk(
                content=[TextBlock(text="日历创建失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日历条目已创建 entryId=%s user_id=%s session_id=%s date=%s",
            entry_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            date,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "created", "entryId": entry_id},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由日历事件桥中间件发布(会话事件流)
            metadata={
                CALENDAR_CHANGED_EVENT: {
                    "action": "created",
                    "entryId": entry_id,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        create_calendar_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部日程创建工具，无需确认。",
        ),
    )


def create_calendar_update_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：修改日历条目工具(日程CRUD工具组成员；定位歧义时 AI 先调
    查询再携 entryId 修改)。"""

    async def update_calendar_entry_tool(
        entryId: str,
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """更新用户指定的一条日历条目;字段口径与创建一致(起止为完整
        日期时间可跨日)。

        Args:
            entryId: 目标条目 id(必要时先经 calendar_query 定位)。
            date: 条目所属日期,格式 "YYYY-MM-DD";带时间条目以开始日期为准。
            title: 事项标题(必填,不超过 50 字)。
            startTime: 开始时间 "YYYY-MM-DDTHH:MM",可空;与 endTime 同空或同非空。
            endTime: 结束时间 "YYYY-MM-DDTHH:MM",可空且须晚于开始时间。
        """
        try:
            await update_calendar_entry(
                entryId,
                {
                    "date": date,
                    "title": title,
                    "content": None,
                    "startTime": startTime,
                    "endTime": endTime,
                },
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日历修改失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日历修改失败 entryId=%s user_id=%s code=%s",
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历修改失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日历条目已更新 entryId=%s user_id=%s session_id=%s",
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "updated", "entryId": entryId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由日历事件桥中间件发布(会话事件流)
            metadata={
                CALENDAR_CHANGED_EVENT: {
                    "action": "updated",
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        update_calendar_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部日程修改工具，无需确认。",
        ),
    )


def create_calendar_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除日历条目工具（日程CRUD工具组成员；状态注入：首次调用
    生成确认题要求模型经 AskUser 提问，同回复内用户选择「确认删除」的
    卡片答案作为唯一删除证据，证据不足零删除并写审计）。"""

    async def delete_calendar_entry_tool(
        entryId: str,
        _agent_state: AgentState,
    ) -> ToolChunk:
        """删除用户指定的日历条目;必须先经用户确认(工具会返回需逐字
        提交给 AskUser 的确认题)。

        Args:
            entryId: 目标条目 id。
        """
        cookie = credential.get("cookie", "")
        user_id = credential.get("user_id", "")
        session_id = credential.get("session_id", "")
        try:
            entry = await get_calendar_entry(entryId, cookie)
        except InternalApiError as error:
            logger.error(
                "日历删除目标取数失败 entryId=%s user_id=%s code=%s",
                entryId,
                user_id,
                error.code,
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="calendar",
                target_id=entryId,
                result="rejected",
                reason="target_load_failed",
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        title = entry.get("title")
        if not isinstance(title, str) or not title.strip():
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="calendar",
                target_id=entryId,
                result="rejected",
                reason="target_load_failed",
            )
            return ToolChunk(
                content=[TextBlock(text="日历删除失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        target = DeleteTarget(
            target_type="calendar", target_id=entryId, name=title
        )
        state = _agent_state
        intent = state.middle_context.get(PENDING_INTENT_KEY)
        expected_questions = (
            intent.get("questions") if isinstance(intent, dict) else None
        )
        same_intent = (
            isinstance(intent, dict)
            and intent.get("reply_id") == state.reply_id
            and intent.get("target_type") == target.target_type
            and intent.get("target_id") == target.target_id
            and isinstance(expected_questions, dict)
        )
        if not same_intent:
            target_changed = isinstance(intent, dict) and (
                intent.get("target_type") != target.target_type
                or intent.get("target_id") != target.target_id
            )
            questions = build_delete_confirmation_questions(target)
            state.middle_context[PENDING_INTENT_KEY] = build_pending_intent(
                state.reply_id, target, questions
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="calendar",
                target_id=entryId,
                result="rejected",
                reason="target_changed" if target_changed else "confirmation_required",
            )
            return ToolChunk(
                content=[
                    TextBlock(
                        text=(
                            "删除前必须经用户确认。请立即调用 AskUser 工具，"
                            "questions 参数逐字使用以下 JSON（不得改写题干或选项）：\n"
                            f"{json.dumps(questions, ensure_ascii=False)}\n"
                            "用户作答后再次调用本工具（相同 entryId）继续；"
                            "仅当用户选择「确认删除」时才会执行删除。"
                        )
                    ),
                ],
                state=ToolResultState.RUNNING,
                is_last=True,
            )
        evidence = check_delete_evidence(
            state=state,
            agent_name=resolve_reply_agent_name(state),
            reply_id=state.reply_id,
            target=target,
            expected_questions=expected_questions,
        )
        state.middle_context.pop(PENDING_INTENT_KEY, None)
        if evidence.decision != "confirmed":
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="calendar",
                target_id=entryId,
                result="rejected",
                reason=evidence.reason,
            )
            if evidence.decision == "cancelled":
                text = "用户已取消删除，未执行任何删除操作；除非用户再次明确要求，不要再发起删除。"
            elif evidence.decision == "other":
                text = "用户未选择确认删除（填写了其他答复），未执行任何删除操作；请按用户答复继续对话，不要删除。"
            else:
                text = "尚未获得有效确认，未执行任何删除操作；请先按删除确认流程向用户发起 AskUser 确认并等待作答后再重试。"
            return ToolChunk(
                content=[TextBlock(text=text)],
                state=ToolResultState.RUNNING,
                is_last=True,
            )
        try:
            await delete_calendar_entry(entryId, cookie)
        except InternalApiError as error:
            logger.error(
                "日历删除失败 entryId=%s user_id=%s code=%s",
                entryId,
                user_id,
                error.code,
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="calendar",
                target_id=entryId,
                result="rejected",
                reason="delete_failed",
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日历条目已删除 entryId=%s user_id=%s session_id=%s",
            entryId,
            user_id,
            session_id,
        )
        record_delete_audit(
            logger,
            user_id=user_id,
            session_id=session_id,
            target_type="calendar",
            target_id=entryId,
            result="deleted",
            reason=evidence.reason,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "deleted", "entryId": entryId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由日历事件桥中间件发布(会话事件流)
            metadata={
                CALENDAR_CHANGED_EVENT: {
                    "action": "deleted",
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        delete_calendar_entry_tool,
        is_state_injected=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部日程删除工具：删除确认由 AskUser 证据校验守护，无需额外确认。",
        ),
    )
