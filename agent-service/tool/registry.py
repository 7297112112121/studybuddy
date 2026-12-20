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
from tool.server_classroom import (
    create_classroom_create_tool,
    create_classroom_delete_tool,
    create_classroom_query_tool,
    create_classroom_rename_tool,
    create_classroom_set_language_tool,
    create_classroom_update_tool,
)
from tool.server_plan import (
    create_plan_collect_tool,
    create_plan_create_entry_tool,
    create_plan_create_tool,
    create_plan_delete_tool,
    create_plan_query_tool,
    create_plan_remove_tool,
    create_plan_rename_tool,
)
from tool.server_quiz import create_quiz_generate_tool
from tool.server_web_fetch import create_web_fetch_tool
from tool.server_web_search import create_web_search_tool


@dataclass(frozen=True)
class InternalToolSpec:
    """内部工具规格:factory 构造工具(credential 为该租户会话凭据 holder
    活引用)；requires_credential 为真时装配工厂须解析工具凭据并注入
    tool_api_key/agent_id（AXY-58）。"""

    factory: Callable[[dict[str, str]], ToolBase]
    requires_credential: bool = False


# key 与平台库 tool 行的 key 列对齐;四个日历 key 同属"日程CRUD"工具组
# (组键与整体启停真源在平台库 tool.toolGroupKey,本表只承载实现装配)
INTERNAL_TOOL_REGISTRY: dict[str, InternalToolSpec] = {
    "calendar_query": InternalToolSpec(factory=create_calendar_query_tool),
    "calendar_create": InternalToolSpec(factory=create_calendar_create_tool),
    "calendar_update": InternalToolSpec(factory=create_calendar_update_tool),
    "calendar_delete": InternalToolSpec(factory=create_calendar_delete_tool),
    # 七个计划 key 同属"计划CRUD"工具组(同上,整体启停真源在平台库)
    "plan_query": InternalToolSpec(factory=create_plan_query_tool),
    "plan_create": InternalToolSpec(factory=create_plan_create_tool),
    "plan_create_entry": InternalToolSpec(
        factory=create_plan_create_entry_tool
    ),
    "plan_collect": InternalToolSpec(factory=create_plan_collect_tool),
    "plan_rename": InternalToolSpec(factory=create_plan_rename_tool),
    "plan_remove": InternalToolSpec(factory=create_plan_remove_tool),
    "plan_delete": InternalToolSpec(factory=create_plan_delete_tool),
    # 六个课堂代码 key 同属"课堂代码CRUD"工具组(同上,整体启停真源在平台库)
    "classroom_query": InternalToolSpec(
        factory=create_classroom_query_tool
    ),
    "classroom_create": InternalToolSpec(
        factory=create_classroom_create_tool
    ),
    "classroom_update": InternalToolSpec(
        factory=create_classroom_update_tool
    ),
    "classroom_set_language": InternalToolSpec(
        factory=create_classroom_set_language_tool
    ),
    "classroom_rename": InternalToolSpec(
        factory=create_classroom_rename_tool
    ),
    "classroom_delete": InternalToolSpec(
        factory=create_classroom_delete_tool
    ),
    # 出题入库 key 属"出题"工具组(组键与整体启停真源在平台库)
    "quiz_generate": InternalToolSpec(factory=create_quiz_generate_tool),
    # 联网搜索两个 key 同属"联网搜索"工具组(组键与整体启停真源在平台库)
    "web_search": InternalToolSpec(
        factory=create_web_search_tool, requires_credential=True
    ),
    "web_fetch": InternalToolSpec(
        factory=create_web_fetch_tool, requires_credential=True
    ),
}
