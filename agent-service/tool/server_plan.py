"""服务端计划工具：查询与写（创建/计划内新建/收纳/重命名/移出/删除
两段式，AXY-41）。设计骨架——工厂与闭包签名定型（入参即 LLM 工具
schema），实现归实现波次；实现期在 tool/registry.py 登记 7 个 key。

词汇与形态对齐 tool/server_calendar.py（日程CRUD 同构）：凭据经会话
闭包注入；写成功回执变更摘要 JSON 入 ToolChunk.metadata 交事件桥发布
（plan_events.PlanEventBridgeMiddleware）；删除两段式永不裸删（BR-5）。
"""

import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from plan_events import (
    PLAN_CHANGED_EVENT,
    PLAN_DELETE_CONFIRM_EVENT,
)

from adapters.plan import (
    collect_plan_entry,
    create_plan,
    create_plan_entry,
    delete_plan,
    get_plan_entries,
    list_plans,
    list_unplanned_entries,
    remove_plan_entry,
    rename_plan,
    request_delete_confirm,
)
from adapters.next_client import InternalApiError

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
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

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
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

    return FunctionTool(plan_create_tool)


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
        时间可空、结束晚于开始）。

        Args:
            planId: 目标计划 id。
            date: 日程所属日期，格式 "YYYY-MM-DD"。
            title: 事项标题（必填，不超过 50 字）。
            startTime: 开始时间 "HH:MM"，可空。
            endTime: 结束时间 "HH:MM"，可空且须晚于开始。
        """
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

    return FunctionTool(plan_create_entry_tool)


def create_plan_collect_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：收纳工具（本人无计划日程收进本人计划）。"""

    async def plan_collect_tool(planId: str, entryId: str) -> ToolChunk:
        """把用户指定的无计划日程收进指定计划。

        Args:
            planId: 目标计划 id。
            entryId: 目标日程 id（须为本人无计划日程）。
        """
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

    return FunctionTool(plan_collect_tool)


def create_plan_rename_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：重命名计划工具（写成功回执 updated）。"""

    async def plan_rename_tool(planId: str, name: str) -> ToolChunk:
        """重命名用户指定的计划。

        Args:
            planId: 目标计划 id。
            name: 新计划名称（必填，不超过 50 字）。
        """
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

    return FunctionTool(plan_rename_tool)


def create_plan_remove_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：移出工具（日程移出计划回无计划态，日程自身不删）。"""

    async def plan_remove_tool(planId: str, entryId: str) -> ToolChunk:
        """把用户指定日程移出指定计划（日程本身保留）。

        Args:
            planId: 目标计划 id。
            entryId: 目标日程 id。
        """
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

    return FunctionTool(plan_remove_tool)


def create_plan_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除计划工具（计划CRUD工具组成员；两段式:发起段建确认
    请求,执行段携确认 id 删除,永不裸删；删除计划不清日程）。"""

    async def plan_delete_tool(
        planId: str,
        confirmRequestId: str | None = None,
    ) -> ToolChunk:
        """删除用户指定的计划；删除前必须经用户确认；成员日程不被删除。

        Args:
            planId: 目标计划 id。
            confirmRequestId: 确认请求 id（发起段返回；未经用户确认不得
                携带执行段语义）。
        """
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")

    return FunctionTool(plan_delete_tool)
