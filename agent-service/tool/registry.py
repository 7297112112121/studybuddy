"""系统内部工具注册表：tool key → 工具规格（组装归 agent_tools，实现归
各 server_* 文件）。

框架无 DB 工具注册表——「工具是代码对象」为框架基本立场（官方工具注入
唯一钩子 extra_agent_tools 返回 ToolBase 列表），本 dict 仅是应用侧组织；
新内部工具随代码发版在此登记，工具行随迁移种子插入平台库（两段式上线）。
未注册 key 由工厂跳过并留痕（异常兜底裁决），不中断对话。

gate 词汇(AXY-30 真话门,BR-04/D-04):query=查询类(管家门关时保留);
transactional=个性化事务类(管家门关时不装配)。mcp 工具不经注册表,
门关时默认按 transactional 处理(个性化事务,被门)。
"""

from collections.abc import Callable
from dataclasses import dataclass

from agentscope.tool import ToolBase

from tool.server_calendar import create_calendar_query_tool
from tool.server_positions import create_position_list_tool

GATE_QUERY = "query"
GATE_TRANSACTIONAL = "transactional"


@dataclass(frozen=True)
class InternalToolSpec:
    """内部工具规格:factory 构造工具(credential 为该租户会话凭据 holder
    活引用),gate 承载真话门控词汇。"""

    factory: Callable[[dict[str, str]], ToolBase]
    gate: str


# key 与平台库 tool 行的 key 列对齐
INTERNAL_TOOL_REGISTRY: dict[str, InternalToolSpec] = {
    "calendar_query": InternalToolSpec(
        factory=create_calendar_query_tool, gate=GATE_TRANSACTIONAL
    ),
    "position_list": InternalToolSpec(
        factory=create_position_list_tool, gate=GATE_QUERY
    ),
}
