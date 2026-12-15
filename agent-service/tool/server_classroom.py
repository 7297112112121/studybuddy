"""服务端课堂代码工具：查询与写（创建/改写/语言切换/重命名/删除两段式，
AXY-39）。形态逐字对齐 tool/server_plan.py（计划CRUD 同构）：凭据经会话
闭包注入；写成功回执变更摘要 JSON 入 ToolChunk.content（文本）+ 事件载荷
入 ToolChunk.metadata（classroom_events.CLASSROOM_CHANGED_EVENT 键）交
事件桥中间件发布；删除两段式永不裸删（BR-5）。

删除确认卡片载荷经 metadata（CLASSROOM_DELETE_CONFIRM_EVENT 键）发布，
值形对齐 Next 侧 src/share/ai/classroom-events.ts 契约（{requestId,
codeId, codeName}）；变更载荷 {action, codeId}，动作词汇
created/updated/renamed/deleted（语言切换归 updated）。

设计骨架：六工厂壳落盘，实现归实现波次。
"""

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
    """工厂：课堂代码查询工具（两类读：列表元数据/指定份内容；只读放行）。

    设计骨架：实现归实现波次。
    """

    async def classroom_query(kind: str, codeId: str | None = None) -> ToolChunk:
        """查询课堂代码数据：kind=list 读本人代码列表元数据（含上次打开
        指针）；kind=code 读指定份完整内容（需 codeId）。

        Args:
            kind: 查询类别，"list" | "code"。
            codeId: 目标代码 id（kind=code 时必填）。
        """
        # TODO(AXY-39 实现波次)：对齐 server_plan.plan_query——adapter 取数，
        # JSON 回执，InternalApiError 错误块
        raise NotImplementedError("AXY-39 实现波次")
        yield  # pragma: no cover

    return FunctionTool(
        classroom_query,  # type: ignore[arg-type]
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读课堂代码查询，无需确认。",
        ),
    )


def create_classroom_create_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：新建课堂代码工具（仅名称，BR-12；写成功回执 created 并交
    事件桥发布）。设计骨架：实现归实现波次。"""

    async def classroom_create_tool(name: str) -> ToolChunk:
        """为用户创建一份课堂代码（初始空内容、默认语言 python）。

        Args:
            name: 代码名称（必填，不超过 50 字，名下唯一）。
        """
        # TODO(AXY-39 实现波次)：对齐 server_plan.plan_create_tool
        raise NotImplementedError("AXY-39 实现波次")
        yield  # pragma: no cover

    return FunctionTool(classroom_create_tool)  # type: ignore[arg-type]


def create_classroom_update_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：改写课堂代码工具（内容覆盖写，content+language 原子覆盖，
    与页面保存同一校验真源）。设计骨架：实现归实现波次。"""

    async def classroom_update_tool(codeId: str, content: str) -> ToolChunk:
        """把用户指定代码的内容改写为提供的新内容。

        Args:
            codeId: 目标代码 id。
            content: 改写后的完整代码内容（不超过 64KB）。
        """
        # TODO(AXY-39 实现波次)：对齐 server_plan 写工具——语言沿用既有档位
        raise NotImplementedError("AXY-39 实现波次")
        yield  # pragma: no cover

    return FunctionTool(classroom_update_tool)  # type: ignore[arg-type]


def create_classroom_set_language_tool(
    credential: dict[str, str],
) -> FunctionTool:
    """工厂：语言切换工具（读既有内容+PUT 新语言原子覆盖，回执 updated）。
    设计骨架：实现归实现波次。"""

    async def classroom_set_language_tool(codeId: str, language: str) -> ToolChunk:
        """把用户指定代码的语言档位切换为指定语言（内容不变）。

        Args:
            codeId: 目标代码 id。
            language: 目标语言，"python" | "javascript" | "java" | "cpp"。
        """
        # TODO(AXY-39 实现波次)：先读既有内容再以新语言覆盖保存
        raise NotImplementedError("AXY-39 实现波次")
        yield  # pragma: no cover

    return FunctionTool(classroom_set_language_tool)  # type: ignore[arg-type]


def create_classroom_rename_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：重命名工具（名称端点，回执 renamed）。设计骨架：实现归实现
    波次。"""

    async def classroom_rename_tool(codeId: str, name: str) -> ToolChunk:
        """重命名用户指定的代码。

        Args:
            codeId: 目标代码 id。
            name: 新名称（必填，不超过 50 字，名下唯一）。
        """
        # TODO(AXY-39 实现波次)：对齐 rename_classroom_code 通道
        raise NotImplementedError("AXY-39 实现波次")
        yield  # pragma: no cover

    return FunctionTool(classroom_rename_tool)  # type: ignore[arg-type]


def create_classroom_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除课堂代码工具（两段式:发起段建确认请求,执行段携确认 id
    删除,永不裸删；运行记录级联删除由服务端事务承载——D-15）。设计骨架：
    实现归实现波次。"""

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
        # TODO(AXY-39 实现波次)：对齐 server_plan.plan_delete_tool 两段式
        raise NotImplementedError("AXY-39 实现波次")
        yield  # pragma: no cover

    return FunctionTool(classroom_delete_tool)  # type: ignore[arg-type]
