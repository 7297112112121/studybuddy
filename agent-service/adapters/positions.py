"""职位资源半边：内部职位清单端点的路径与载荷形知识，本文件不发 HTTP。

取数经内网 client 服务级通用形（next_client.fetch_ok_data_service，令牌
鉴权），载荷形断言不过按 LOAD_FAILED 归一，由调用方分臂。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data_service

_POSITIONS_PATH = "/api/internal/positions"


async def fetch_positions() -> list[dict[str, Any]]:
    """GET /api/internal/positions：返回管理员配置的职位清单（不含用户
    级角色）；载荷形断言不过按 LOAD_FAILED 归一。"""
    data: Any = await fetch_ok_data_service(_POSITIONS_PATH)
    positions = data.get("positions") if isinstance(data, dict) else None
    if not isinstance(positions, list):
        raise InternalApiError("LOAD_FAILED") from None
    return positions
