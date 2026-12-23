"""服务端课堂代码工具：查询与写（创建/改写/语言切换/重命名/删除，
AXY-39）。形态逐字对齐 tool/server_plan.py（计划CRUD 同构）：凭据经会话
闭包注入；写成功回执变更摘要 JSON 入 ToolChunk.content（文本）+ 事件载荷
入 ToolChunk.metadata（events.classroom.CLASSROOM_CHANGED_EVENT 键）交
事件桥中间件发布；删除经 AskUser 确认证据校验（BR-5）。

变更载荷 {action, codeId}，动作词汇 created/updated/renamed/deleted
（语言切换归 updated）。
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, ToolChunk

from events.classroom import CLASSROOM_CHANGED_EVENT

from adapters.classroom import (
    create_classroom_code,
    delete_classroom_code,
    get_classroom_code,
    list_classroom_codes,
    rename_classroom_code,
    save_classroom_code,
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


def create_classroom_query_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：课堂代码查询工具（两类读：列表元数据/指定份内容；只读放行）。"""

    async def classroom_query(kind: str, codeId: str | None = None) -> ToolChunk:
        """查询课堂代码数据：kind=list 读本人代码列表元数据（含上次打开
        指针）；kind=code 读指定份完整内容（需 codeId）。

        Args:
            kind: 查询类别，"list" | "code"。
            codeId: 目标代码 id（kind=code 时必填）。
        """
        if kind not in ("list", "code") or (kind == "code" and not codeId):
            return ToolChunk(
                content=[TextBlock(text="课堂代码查询失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        try:
            if kind == "list":
                data = await list_classroom_codes(credential.get("cookie", ""))
            else:
                data = await get_classroom_code(codeId, credential.get("cookie", ""))
        except InternalApiError as error:
            logger.error(
                "课堂代码查询失败 kind=%s codeId=%s user_id=%s code=%s",
                kind,
                codeId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码查询失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        return ToolChunk(
            content=[TextBlock(text=json.dumps(data, ensure_ascii=False))],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        classroom_query,
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读课堂代码查询，无需确认。",
        ),
    )


def create_classroom_create_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：新建课堂代码工具（仅名称，BR-12；写成功回执 created 并交
    事件桥发布）。"""

    async def classroom_create_tool(name: str) -> ToolChunk:
        """为用户创建一份课堂代码（初始空内容、默认语言 python）。

        Args:
            name: 代码名称（必填，不超过 50 字，名下唯一）。
        """
        try:
            code = await create_classroom_code(
                {"name": name},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="课堂代码创建失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码创建失败 user_id=%s code=%s name=%s",
                credential.get("user_id", ""),
                error.code,
                name,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码创建失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        code_id = ""
        if isinstance(code, dict):
            code_id = str(code.get("id", ""))
        if not code_id:
            return ToolChunk(
                content=[TextBlock(text="课堂代码创建失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "课堂代码已创建 codeId=%s user_id=%s session_id=%s name=%s",
            code_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            name,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "created", "codeId": code_id},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由课堂代码事件桥中间件发布(会话事件流)
            metadata={
                CLASSROOM_CHANGED_EVENT: {
                    "action": "created",
                    "codeId": code_id,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        classroom_create_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部课堂代码创建工具，无需确认。",
        ),
    )


def create_classroom_update_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：改写课堂代码工具（内容覆盖写，content+language 原子覆盖，
    与页面保存同一校验真源）。"""

    async def classroom_update_tool(codeId: str, content: str) -> ToolChunk:
        """把用户指定代码的内容改写为提供的新内容。

        Args:
            codeId: 目标代码 id。
            content: 改写后的完整代码内容（不超过 64KB）。
        """
        # 先读既有档位，语言沿用不改（改写只动内容）
        try:
            existing = await get_classroom_code(
                codeId, credential.get("cookie", "")
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码改写读取失败 codeId=%s user_id=%s code=%s",
                codeId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码改写失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        language = (
            str(existing.get("language", "python"))
            if isinstance(existing, dict)
            else "python"
        )
        try:
            await save_classroom_code(
                codeId,
                {"content": content, "language": language},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="课堂代码改写失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码改写失败 codeId=%s user_id=%s code=%s",
                codeId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码改写失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "课堂代码已改写 codeId=%s user_id=%s session_id=%s",
            codeId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "updated", "codeId": codeId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由课堂代码事件桥中间件发布(会话事件流)
            metadata={
                CLASSROOM_CHANGED_EVENT: {
                    "action": "updated",
                    "codeId": codeId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        classroom_update_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部课堂代码改写工具，无需确认。",
        ),
    )


def create_classroom_set_language_tool(
    credential: dict[str, str],
) -> FunctionTool:
    """工厂：语言切换工具（读既有内容+PUT 新语言原子覆盖，回执 updated）。"""

    async def classroom_set_language_tool(codeId: str, language: str) -> ToolChunk:
        """把用户指定代码的语言档位切换为指定语言（内容不变）。

        Args:
            codeId: 目标代码 id。
            language: 目标语言，"python" | "javascript" | "java" | "cpp"。
        """
        # 先读既有内容，改写只动语言档位
        try:
            existing = await get_classroom_code(
                codeId, credential.get("cookie", "")
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码语言切换读取失败 codeId=%s user_id=%s code=%s",
                codeId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码语言切换失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        content = (
            str(existing.get("content") or "")
            if isinstance(existing, dict)
            else ""
        )
        try:
            await save_classroom_code(
                codeId,
                {"content": content, "language": language},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="课堂代码语言切换失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码语言切换失败 codeId=%s user_id=%s code=%s language=%s",
                codeId,
                credential.get("user_id", ""),
                error.code,
                language,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码语言切换失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "课堂代码语言已切换 codeId=%s language=%s user_id=%s session_id=%s",
            codeId,
            language,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "updated", "codeId": codeId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由课堂代码事件桥中间件发布(会话事件流)
            metadata={
                CLASSROOM_CHANGED_EVENT: {
                    "action": "updated",
                    "codeId": codeId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        classroom_set_language_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部课堂代码语言切换工具，无需确认。",
        ),
    )


def create_classroom_rename_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：重命名工具（名称端点，回执 renamed）。"""

    async def classroom_rename_tool(codeId: str, name: str) -> ToolChunk:
        """重命名用户指定的代码。

        Args:
            codeId: 目标代码 id。
            name: 新名称（必填，不超过 50 字，名下唯一）。
        """
        try:
            await rename_classroom_code(
                codeId,
                {"name": name},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="课堂代码重命名失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码重命名失败 codeId=%s user_id=%s code=%s name=%s",
                codeId,
                credential.get("user_id", ""),
                error.code,
                name,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码重命名失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "课堂代码已重命名 codeId=%s user_id=%s session_id=%s name=%s",
            codeId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            name,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "renamed", "codeId": codeId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由课堂代码事件桥中间件发布(会话事件流)
            metadata={
                CLASSROOM_CHANGED_EVENT: {
                    "action": "renamed",
                    "codeId": codeId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        classroom_rename_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部课堂代码重命名工具，无需确认。",
        ),
    )


def create_classroom_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除课堂代码工具（状态注入：首次调用生成确认题要求模型经
    AskUser 提问，同回复内用户选择「确认删除」的卡片答案作为唯一删除
    证据，证据不足零删除并写审计；运行记录级联删除由服务端事务承载
    ——D-15）。"""

    async def classroom_delete_tool(
        codeId: str,
        _agent_state: AgentState,
    ) -> ToolChunk:
        """删除用户指定的代码;必须先经用户确认(工具会返回需逐字提交给
        AskUser 的确认题)。

        Args:
            codeId: 目标代码 id。
        """
        cookie = credential.get("cookie", "")
        user_id = credential.get("user_id", "")
        session_id = credential.get("session_id", "")
        try:
            code_view = await get_classroom_code(codeId, cookie)
        except InternalApiError as error:
            logger.error(
                "课堂代码删除目标取数失败 codeId=%s user_id=%s code=%s",
                codeId,
                user_id,
                error.code,
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="classroom",
                target_id=codeId,
                result="rejected",
                reason="target_load_failed",
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        name = code_view.get("name") if isinstance(code_view, dict) else None
        if not isinstance(name, str) or not name.strip():
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="classroom",
                target_id=codeId,
                result="rejected",
                reason="target_load_failed",
            )
            return ToolChunk(
                content=[TextBlock(text="课堂代码删除失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        target = DeleteTarget(
            target_type="classroom", target_id=codeId, name=name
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
                target_type="classroom",
                target_id=codeId,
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
                            "用户作答后再次调用本工具（相同 codeId）继续；"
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
                target_type="classroom",
                target_id=codeId,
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
            await delete_classroom_code(codeId, cookie)
        except InternalApiError as error:
            logger.error(
                "课堂代码删除失败 codeId=%s user_id=%s code=%s",
                codeId,
                user_id,
                error.code,
            )
            record_delete_audit(
                logger,
                user_id=user_id,
                session_id=session_id,
                target_type="classroom",
                target_id=codeId,
                result="rejected",
                reason="delete_failed",
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "课堂代码已删除 codeId=%s user_id=%s session_id=%s",
            codeId,
            user_id,
            session_id,
        )
        record_delete_audit(
            logger,
            user_id=user_id,
            session_id=session_id,
            target_type="classroom",
            target_id=codeId,
            result="deleted",
            reason=evidence.reason,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "deleted", "codeId": codeId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由课堂代码事件桥中间件发布(会话事件流)
            metadata={
                CLASSROOM_CHANGED_EVENT: {
                    "action": "deleted",
                    "codeId": codeId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        classroom_delete_tool,
        is_state_injected=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部课堂代码删除工具：删除确认由 AskUser 证据校验守护，无需额外确认。",
        ),
    )
