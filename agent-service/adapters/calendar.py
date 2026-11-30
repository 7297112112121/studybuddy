"""日历资源半边：统一接口日历端点的路径/参数/载荷形知识。

取数经内网 client 通用形（next_client.fetch_ok_data），本文件只持资源
知识，不发 HTTP；载荷形断言失败归一 InternalApiError。
"""

from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data


async def fetch_calendar_entries(week: str, cookie: str) -> list[dict[str, Any]]:
    """GET /api/calendar/entries?week=：按周锚（周一）取条目集合。"""
    data = await fetch_ok_data("/api/calendar/entries", cookie, {"week": week})
    if not isinstance(data, list):
        raise InternalApiError("LOAD_FAILED")
    return data
