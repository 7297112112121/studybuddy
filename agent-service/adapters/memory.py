"""agent 记忆开关半边：按 agent 反查长期记忆开关（记忆中间件装配消费）。

传输经内网 client 服务级通用形（next_client，令牌鉴权），本文件只持端点
与载荷形知识，不发 HTTP；取数失败（LOAD_FAILED）上抛由调用方分臂。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data_service

_MEMORY_STATE_PATH = "/api/internal/agent-memory"


async def fetch_agent_memory_enabled(agent_id: str) -> bool:
    """GET /api/internal/agent-memory?agentId=：返回该 agent 是否开启长期
    记忆（缺行/预定义实例为 false）；载荷形断言不过按 LOAD_FAILED 归一。"""
    data = await fetch_ok_data_service(
        _MEMORY_STATE_PATH, params={"agentId": agent_id}
    )
    enabled = data.get("memoryEnabled") if isinstance(data, dict) else None
    if not isinstance(enabled, bool):
        raise InternalApiError("LOAD_FAILED") from None
    return enabled