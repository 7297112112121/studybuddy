"""服务端查询工具：按周锚查询用户日历条目（FunctionTool，只读免确认）。

取数与周锚契约校验均归 adapters/calendar 资源半边（入参非法抛 ValueError，
与取数失败臂分臂）；会话凭据经会话闭包注入，每请求刷新（见试点轨会话
令牌透传裁决）。本文件只持 AI 协议面：schema/ToolChunk/权限。
"""

import json

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.calendar import fetch_calendar_entries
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
