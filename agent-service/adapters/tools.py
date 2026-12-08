"""工具装配半边：agent 已启用绑定工具的装配清单反查（extra_agent_tools
工厂消费）。

传输经内网 client 服务级通用形（next_client，令牌鉴权），本文件只持端
点与载荷形知识，不发 HTTP；取数失败（LOAD_FAILED）上抛由调用方分臂。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data_service

_TOOL_ASSEMBLY_PATH = "/api/internal/tool-assembly"


async def fetch_tool_assembly(agent_id: str) -> list[dict[str, Any]]:
    """GET /api/internal/tool-assembly?agentId=：返回该 agent 已启用绑定
    工具清单（internal 持注册表 key；mcp 持连接配置与凭据引用，密钥由
    调用方经框架凭据存储就地解析）；载荷形断言不过按 LOAD_FAILED 归一。"""
    data: Any = await fetch_ok_data_service(
        _TOOL_ASSEMBLY_PATH, params={"agentId": agent_id}
    )
    tools = data.get("tools") if isinstance(data, dict) else None
    if not isinstance(tools, list):
        raise InternalApiError("LOAD_FAILED") from None
    for entry in tools:
        if not isinstance(entry, dict) or entry.get("kind") not in (
            "internal",
            "mcp",
        ):
            raise InternalApiError("LOAD_FAILED") from None
    return tools
