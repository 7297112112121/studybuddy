"""服务端计划工具：查询与写（创建/计划内新建/收纳/重命名/移出/删除，
AXY-41）。形态逐字对齐 tool/server_calendar.py（日程CRUD 同构）：
凭据经会话闭包注入；写成功回执变更摘要 JSON 入 ToolChunk.content（文本）
+ 事件载荷入 ToolChunk.metadata（events.plan.PLAN_CHANGED_EVENT 键）交
事件桥中间件发布；删除经 AskUser 确认证据校验（BR-5）。

变更载荷 {action, planId, entryId(可空)}。
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, ToolChunk

from events.plan import PLAN_CHANGED_EVENT

from adapters.plan import (
    collect_plan_entry,
    create_plan,
    create_plan_entry,
    delete_plan,
    get_plan,
    get_plan_entries,
    list_plans,
    list_unplanned_entries,
    remove_plan_entry,
    rename_plan,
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


def create_plan_query_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：计划查询工具（三类读：plans/entries/unplanned；只读放行）。"""

    async def plan_query(kind: str, planId: str | None = None) -> ToolChunk:
        """查询计划数据：kind=plans 读计划清单；kind=entries 读指定计划
        线性视图（需 planId）；kind=unplanned 读本人无计划日程。

        Args:
            kind: 查询类别，"plans" | "entries" | "unplanned"。
            planId: 目标计划 id（kind=entries 时必填）。
        """
        if kind not in ("plans", "entries", "unplanned") or (
            kind == "entries" and not planId
        ):
            return ToolChunk(
                content=[TextBlock(text="计划查询失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        try:
            if kind == "plans":
                data = await list_plans(credential.get("cookie", ""))
            elif kind == "entries":
                data = await get_plan_entries(planId, credential.get("cookie", ""))
            else:
                data = await list_unplanned_entries(credential.get("cookie", ""))
        except InternalApiError as error:
            logger.error(
                "计划查询失败 kind=%s planId=%s user_id=%s code=%s",
                kind,
                planId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划查询失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        return ToolChunk(
            content=[TextBlock(text=json.dumps(data, ensure_ascii=False))],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_query,
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读计划查询，无需确认。",
        ),
    )


def create_plan_create_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建计划工具（计划CRUD工具组成员；写成功回执 created）。"""

    async def plan_create_tool(name: str) -> ToolChunk:
        """为用户创建计划。

        Args:
            name: 计划名称（必填，不超过 50 字）。
        """
        try:
            plans = await create_plan(
                {"name": name},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="计划创建失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "计划创建失败 user_id=%s code=%s name=%s",
                credential.get("user_id", ""),
                error.code,
                name,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划创建失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        plan_id = ""
        if plans and isinstance(plans[0], dict):
            plan_id = str(plans[0].get("id", ""))
        if not plan_id:
            return ToolChunk(
                content=[TextBlock(text="计划创建失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "计划已创建 planId=%s user_id=%s session_id=%s name=%s",
            plan_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            name,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "created", "planId": plan_id, "entryId": None},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "created",
                    "planId": plan_id,
                    "entryId": None,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_create_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划创建工具，无需确认。",
        ),
    )


def create_plan_create_entry_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：计划内新建日程工具（完整日程字段，归属指定计划）。"""

    async def plan_create_entry_tool(
        planId: str,
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """在指定计划内新建日程；字段口径与页面表单一致（标题必填、
        时间可空、结束晚于开始，起止为完整日期时间可跨日）。

        Args:
            planId: 目标计划 id。
            date: 日程所属日期，格式 "YYYY-MM-DD"；带时间日程以开始日期为准。
            title: 事项标题（必填，不超过 50 字）。
            startTime: 开始时间 "YYYY-MM-DDTHH:MM"，可空；与 endTime 同空或同非空。
            endTime: 结束时间 "YYYY-MM-DDTHH:MM"，可空且须晚于开始时间。
        """
        try:
            entries = await create_plan_entry(
                planId,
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
                content=[TextBlock(text="日程收纳失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日程收纳失败 planId=%s user_id=%s code=%s title=%s",
                planId,
                credential.get("user_id", ""),
                error.code,
                title,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日程收纳失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        entry_id = ""
        if entries and isinstance(entries[0], dict):
            entry_id = str(entries[0].get("id", ""))
        if not entry_id:
            return ToolChunk(
                content=[TextBlock(text="日程收纳失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日程已收纳进计划 planId=%s entryId=%s user_id=%s session_id=%s date=%s",
            planId,
            entry_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            date,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {
                            "action": "collected",
                            "planId": planId,
                            "entryId": entry_id,
                        },
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "collected",
                    "planId": planId,
                    "entryId": entry_id,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_create_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划日程新增工具，无需确认。",
        ),
    )


def create_plan_collect_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：收纳工具（本人无计划日程收进本人计划）。"""

    async def plan_collect_tool(planId: str, entryId: str) -> ToolChunk:
        """把用户指定的无计划日程收进指定计划。

        Args:
            planId: 目标计划 id。
            entryId: 目标日程 id（须为本人无计划日程）。
        """
        try:
            await collect_plan_entry(
                planId, entryId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日程收纳失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日程收纳失败 planId=%s entryId=%s user_id=%s code=%s",
                planId,
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日程收纳失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日程已收纳进计划 planId=%s entryId=%s user_id=%s session_id=%s",
            planId,
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {
                            "action": "collected",
                            "planId": planId,
                            "entryId": entryId,
                        },
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "collected",
                    "planId": planId,
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_collect_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划日程收纳工具，无需确认。",
        ),
    )


def create_plan_rename_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：重命名计划工具（写成功回执 updated）。"""

    async def plan_rename_tool(planId: str, name: str) -> ToolChunk:
        """重命名用户指定的计划。

        Args:
            planId: 目标计划 id。
            name: 新计划名称（必填，不超过 50 字）。
        """
        try:
            await rename_plan(
                planId,
                {"name": name},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="计划修改失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "计划修改失败 planId=%s user_id=%s code=%s name=%s",
                planId,
                credential.get("user_id", ""),
                error.code,
                name,
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划修改失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "计划已更新 planId=%s user_id=%s session_id=%s name=%s",
            planId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            name,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "updated", "planId": planId, "entryId": None},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "updated",
                    "planId": planId,
                    "entryId": None,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_rename_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划重命名工具，无需确认。",
        ),
    )


def create_plan_remove_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：移出工具（日程移出计划回无计划态，日程自身不删）。"""

    async def plan_remove_tool(planId: str, entryId: str) -> ToolChunk:
        """把用户指定日程移出指定计划（日程本身保留）。

        Args:
            planId: 目标计划 id。
            entryId: 目标日程 id。
        """
        try:
            await remove_plan_entry(
                planId, entryId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日程移出失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日程移出失败 planId=%s entryId=%s user_id=%s code=%s",
                planId,
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日程移出失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日程已移出计划 planId=%s entryId=%s user_id=%s session_id=%s",
            planId,
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {
                            "action": "removed",
                            "planId": planId,
                            "entryId": entryId,
                        },
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "removed",
                    "planId": planId,
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_remove_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划日程移出工具，无需确认。",
        ),
    )


def create_plan_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除计划工具（计划CRUD工具组成员；状态注入：首次调用生成
    确认题要求模型经 AskUser 提问，同回复内用户选择「确认删除」的卡片
    答案作为唯一删除证据，证据不足零删除并写审计；删除计划不清日程）。"""

    async def plan_delete_tool(
        planId: str,
        _agent_state: AgentState,
    ) -> ToolChunk:
        """删除用户指定的计划;必须先经用户确认(工具会返回需逐字提交给
        AskUser 的确认题);成员日程不被删除。

        Args:
            planId: 目标计划 id。
        """
        cookie = credential.get("cookie", "")
        user_id = credential.get("user_id", "")
        session_id = credential.get("session_id", "")
        try:
            plan_view = await get_plan(planId, cookie)
        except InternalApiError as error:
            logger.error(
                "计划删除目标取数失败 planId=%s user_id=%s code=%s",
                planId,
                user_id,
                error.code,
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="plan",
                target_id=planId,
                result="rejected",
                reason="target_load_failed",
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        name = plan_view.get("name")
        if not isinstance(name, str) or not name.strip():
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="plan",
                target_id=planId,
                result="rejected",
                reason="target_load_failed",
            )
            return ToolChunk(
                content=[TextBlock(text="计划删除失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        target = DeleteTarget(target_type="plan", target_id=planId, name=name)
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
                target_type="plan",
                target_id=planId,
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
                            "用户作答后再次调用本工具（相同 planId）继续；"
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
                target_type="plan",
                target_id=planId,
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
            await delete_plan(planId, cookie)
        except InternalApiError as error:
            logger.error(
                "计划删除失败 planId=%s user_id=%s code=%s",
                planId,
                user_id,
                error.code,
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="plan",
                target_id=planId,
                result="rejected",
                reason="delete_failed",
            )
            return ToolChunk(
                content=[TextBlock(text=f"计划删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "计划已删除 planId=%s user_id=%s session_id=%s",
            planId,
            user_id,
            session_id,
        )
        record_delete_audit(
            logger,
            user_id=user_id,
            session_id=session_id,
            target_type="plan",
            target_id=planId,
            result="deleted",
            reason=evidence.reason,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "deleted", "planId": planId, "entryId": None},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由计划事件桥中间件发布(会话事件流)
            metadata={
                PLAN_CHANGED_EVENT: {
                    "action": "deleted",
                    "planId": planId,
                    "entryId": None,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        plan_delete_tool,
        is_state_injected=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部计划删除工具：删除确认由 AskUser 证据校验守护，无需额外确认。",
        ),
    )
