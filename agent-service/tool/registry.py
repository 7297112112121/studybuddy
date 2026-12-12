"""系统内部工具注册表：tool key → 工具规格（组装归 agent_tools，实现归
各 server_* 文件）。

框架无 DB 工具注册表——「工具是代码对象」为框架基本立场（官方工具注入
唯一钩子 extra_agent_tools 返回 ToolBase 列表），本 dict 仅是应用侧组织；
新内部工具随代码发版在此登记，工具行随迁移种子插入平台库（两段式上线）。
未注册 key 由工厂跳过并留痕（异常兜底裁决），不中断对话。

（AXY-30 真话门控词汇 gate 随管家链路退役移除。）
"""

from collections.abc import Callable
from dataclasses import dataclass

from agentscope.tool import ToolBase

from tool.server_calendar import (
    create_calendar_create_tool,
    create_calendar_delete_tool,
    create_calendar_query_tool,
    create_calendar_update_tool,
)


@dataclass(frozen=True)
class InternalToolSpec:
    """内部工具规格:factory 构造工具(credential 为该租户会话凭据 holder
    活引用)。"""

    factory: Callable[[dict[str, str]], ToolBase]


# key 与平台库 tool 行的 key 列对齐;四个日历 key 同属"日程CRUD"工具组
# (组键与整体启停真源在平台库 tool.toolGroupKey,本表只承载实现装配)
INTERNAL_TOOL_REGISTRY: dict[str, InternalToolSpec] = {
    "calendar_query": InternalToolSpec(factory=create_calendar_query_tool),
    "calendar_create": InternalToolSpec(factory=create_calendar_create_tool),
    "calendar_update": InternalToolSpec(factory=create_calendar_update_tool),
    "calendar_delete": InternalToolSpec(factory=create_calendar_delete_tool),
}
