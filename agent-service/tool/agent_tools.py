"""extra_agent_tools 工厂：按租户组装工具集（组装归 tool，实现归各工具文件）。

框架每轮 chat 组装智能体时按 (user_id, agent_id, session_id) 回调；
凭据经 holder 活引用注入工具闭包（会话令牌透传裁决），本文件不持
工具实现细节。
"""

from agentscope.tool import ToolBase

from adapters.credential_holder import holder_for
from tool.server_calendar import create_calendar_query_tool


async def assemble_tools(user_id: str, agent_id: str, session_id: str) -> list[ToolBase]:
    """为当前租户组装工具列表：日历查询工具（凭据经 holder 活引用）。"""
    return [create_calendar_query_tool(holder_for(user_id))]
