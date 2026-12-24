"""平台 agent 属主资源半边：管理员 id 清单反查（跨属主共享策略消费）。

传输经内网 client 服务级通用形（next_client，令牌鉴权），本文件只持端点
与载荷形知识，不发 HTTP；取数失败（LOAD_FAILED）上抛由调用方分臂。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data_service

_OWNERS_PATH = "/api/internal/agent-owners"


async def fetch_agent_owner_ids() -> list[str]:
    """GET /api/internal/agent-owners：返回管理员（未封禁）用户 id 清单；
    载荷形断言不过按 LOAD_FAILED 归一。"""
    data: Any = await fetch_ok_data_service(_OWNERS_PATH)
    owner_ids = data.get("ownerIds") if isinstance(data, dict) else None
    if not isinstance(owner_ids, list) or not all(
        isinstance(item, str) for item in owner_ids
    ):
        raise InternalApiError("LOAD_FAILED") from None
    return owner_ids
