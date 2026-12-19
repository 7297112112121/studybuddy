"""服务端课堂代码工具：查询与写（创建/改写/语言切换/重命名/删除两段式，
AXY-39）。形态逐字对齐 tool/server_plan.py（计划CRUD 同构）：凭据经会话
闭包注入；写成功回执变更摘要 JSON 入 ToolChunk.content（文本）+ 事件载荷
入 ToolChunk.metadata（classroom_events.CLASSROOM_CHANGED_EVENT 键）交
事件桥中间件发布；删除两段式永不裸删（BR-5）。

删除确认卡片载荷经 metadata（CLASSROOM_DELETE_CONFIRM_EVENT 键）发布，
值形对齐 Next 侧 src/share/ai/classroom-events.ts 契约（{requestId,
codeId, codeName}）；变更载荷 {action, codeId}，动作词汇
created/updated/renamed/deleted（语言切换归 updated）。
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from classroom_events import (
    CLASSROOM_CHANGED_EVENT,
    CLASSROOM_DELETE_CONFIRM_EVENT,
)

from adapters.classroom import (
    create_classroom_code,
    delete_classroom_code,
    get_classroom_code,
    list_classroom_codes,
    rename_classroom_code,
    request_delete_confirm,
    save_classroom_code,
)
from adapters.next_client import InternalApiError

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
    """工厂：删除课堂代码工具（两段式:发起段建确认请求,执行段携确认 id
    删除,永不裸删；运行记录级联删除由服务端事务承载——D-15）。"""

    async def classroom_delete_tool(
        codeId: str,
        confirmRequestId: str | None = None,
    ) -> ToolChunk:
        """删除用户指定的代码；删除前必须经用户确认。

        Args:
            codeId: 目标代码 id。
            confirmRequestId: 确认请求 id（发起段返回；未经用户确认不得
                携带执行段语义）。
        """
        if not confirmRequestId:
            # 发起段：建确认请求等待用户确认,不调删除端点（BR-5 永不裸删）。
            try:
                receipt = await request_delete_confirm(
                    codeId, credential.get("user_id", "")
                )
            except ValueError:
                return ToolChunk(
                    content=[TextBlock(text="课堂代码删除失败：入参非法。")],
                    state=ToolResultState.ERROR,
                    is_last=True,
                )
            except InternalApiError as error:
                logger.error(
                    "删除确认请求创建失败 codeId=%s user_id=%s code=%s",
                    codeId,
                    credential.get("user_id", ""),
                    error.code,
                )
                return ToolChunk(
                    content=[TextBlock(text=f"课堂代码删除失败：{error.code}")],
                    state=ToolResultState.ERROR,
                    is_last=True,
                )
            if isinstance(receipt, list):
                receipt = receipt[0] if receipt else {}
            request_id = str(receipt.get("requestId", ""))
            code_name = str(receipt.get("codeName", ""))
            logger.info(
                "删除确认请求已创建 requestId=%s codeId=%s user_id=%s",
                request_id,
                codeId,
                credential.get("user_id", ""),
            )
            return ToolChunk(
                content=[
                    TextBlock(
                        text=(
                            f"删除确认请求已创建（requestId：{request_id}），"
                            "等待用户确认；用户确认后请携 confirmRequestId "
                            "再次调用以执行删除。"
                        )
                    ),
                ],
                # 确认卡片载荷经 metadata 交由课堂代码事件桥中间件发布
                metadata={
                    CLASSROOM_DELETE_CONFIRM_EVENT: {
                        "requestId": request_id,
                        "codeId": codeId,
                        "codeName": code_name,
                    },
                },
                state=ToolResultState.RUNNING,
                is_last=True,
            )
        # 执行段：携确认请求 id 调删除端点。
        try:
            await delete_classroom_code(
                codeId, confirmRequestId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="课堂代码删除失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "课堂代码删除失败 codeId=%s user_id=%s code=%s",
                codeId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"课堂代码删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "课堂代码已删除 codeId=%s user_id=%s session_id=%s",
            codeId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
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
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部课堂代码删除工具：删除确认由工具两段式流程守护，无需额外确认。",
        ),
    )
