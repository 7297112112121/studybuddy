"""extra_agent_tools 工厂：按租户组装工具集（组装归 tool，实现归各工具文件）。

框架每轮 chat 组装智能体时按 (user_id, agent_id, session_id) 回调；凭据
经 holder 活引用注入工具闭包（会话令牌透传裁决）。装配链裁决（A-纯，
即用即弃）：工具清单经内部端点按 agent 反查（平台库=启用门控与绑定
真源），内部工具查注册表、mcp 工具经官方 MCPClient 构造并展开为
ToolBase；无缓存无实例管理（框架 workspace 实例管理层不复制），连接
失败/未注册 key/残留引用一律跳过并留痕，不中断对话。
"""

import logging

from agentscope.tool import ToolBase

from adapters.credential_holder import holder_for
from adapters.tools import fetch_tool_assembly
from adapters.next_client import InternalApiError
from tool.registry import INTERNAL_TOOL_REGISTRY

logger = logging.getLogger(__name__)


async def assemble_tools(user_id: str, agent_id: str, session_id: str) -> list[ToolBase]:
    """为当前租户组装工具列表：按 agent 已启用绑定装配（每轮直查不缓存）。"""
    # TODO(实现)：取数分臂——InternalApiError → 空清单 + 留痕（对话可用
    #   性优先，工具暂缺；与「跳过+日志」兜底裁决同精神，语义待实现期复核）
    try:
        entries = await fetch_tool_assembly(agent_id)
    except InternalApiError:
        logger.warning("工具装配清单取数失败，本轮按空工具组装 agent=%s", agent_id)
        return []

    tools: list[ToolBase] = []
    credential = holder_for(user_id)
    for entry in entries:
        if entry["kind"] == "internal":
            # TODO(实现)：INTERNAL_TOOL_REGISTRY.get(key) 未注册 → 留痕跳过；
            #   命中 → factory(credential) 追加
            raise NotImplementedError
        # TODO(实现)：mcp 臂——官方 MCPClient 由 connectionConfig 构造，
        #   credentialId 经框架凭据存储就地解析（密钥不经内部端点）；
        #   await client.list_tools() 展开 ToolBase 追加；
        #   构造/连接/展开异常 → 留痕跳过（兜底裁决）
        raise NotImplementedError
    return tools
