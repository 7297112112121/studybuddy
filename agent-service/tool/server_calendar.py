"""
服务端查询工具：按周锚查询用户日历条目
"""

import json

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.calendar import (
    create_calendar_entry,
    delete_calendar_entry,
    fetch_calendar_entries,
    request_delete_confirm,
    update_calendar_entry,
)
from adapters.next_client import InternalApiError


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
    """工厂：创建日历条目工具（日程CRUD工具组成员；设计骨架,实现归实现
    波次——经统一接口写并回执变更摘要）。"""

    async def create_calendar_entry_tool(
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """为用户创建一条日历条目;字段口径与页面表单一致(标题必填、
        时间可空)。

        Args:
            date: 条目所属日期,格式 "YYYY-MM-DD"。
            title: 事项标题(必填,不超过 50 字)。
            startTime: 开始时间 "HH:MM",可空。
            endTime: 结束时间 "HH:MM",可空且须晚于开始。
        """
        raise NotImplementedError("TODO(plan_and_implement):创建工具未实现")

    return FunctionTool(create_calendar_entry_tool)


def create_calendar_update_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：修改日历条目工具(日程CRUD工具组成员;设计骨架,实现归实现
    波次——定位歧义时 AI 先调查询再携 entryId 修改)。"""

    async def update_calendar_entry_tool(
        entryId: str,
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """更新用户指定的一条日历条目;字段口径与创建一致。

        Args:
            entryId: 目标条目 id(必要时先经 calendar_query 定位)。
            date: 条目所属日期,格式 "YYYY-MM-DD"。
            title: 事项标题(必填,不超过 50 字)。
            startTime: 开始时间 "HH:MM",可空。
            endTime: 结束时间 "HH:MM",可空且须晚于开始。
        """
        raise NotImplementedError("TODO(plan_and_implement):修改工具未实现")

    return FunctionTool(update_calendar_entry_tool)


def create_calendar_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除日历条目工具(日程CRUD工具组成员;设计骨架,实现归实现
    波次——两段式:发起段建确认请求,执行段携确认 id 删除,永不裸删)。"""

    async def delete_calendar_entry_tool(
        entryId: str,
        confirmRequestId: str | None = None,
    ) -> ToolChunk:
        """删除用户指定的日历条目;删除前必须经用户确认。

        Args:
            entryId: 目标条目 id。
            confirmRequestId: 确认请求 id(发起段返回;未经用户确认不得携带
                执行段语义)。
        """
        raise NotImplementedError("TODO(plan_and_implement):删除工具未实现")

    return FunctionTool(delete_calendar_entry_tool)
