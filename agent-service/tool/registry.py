"""系统内部工具注册表：tool key → 工具工厂（组装归 agent_tools，实现归
各 server_* 文件）。

框架无 DB 工具注册表——「工具是代码对象」为框架基本立场（官方工具注入
唯一钩子 extra_agent_tools 返回 ToolBase 列表），本 dict 仅是应用侧组织；
新内部工具随代码发版在此登记，工具行随迁移种子插入平台库（两段式上线）。
未注册 key 由工厂跳过并留痕（异常兜底裁决），不中断对话。
"""

from collections.abc import Callable

from agentscope.tool import ToolBase

from tool.server_calendar import create_calendar_query_tool
from tool.server_positions import create_position_list_tool

# key 与平台库 tool 行的 key 列对齐;工厂签名 (credential) → ToolBase,
# credential 为该租户会话凭据 holder（活引用）
INTERNAL_TOOL_REGISTRY: dict[str, Callable[[dict[str, str]], ToolBase]] = {
    "calendar_query": create_calendar_query_tool,
    "position_list": create_position_list_tool,
}
