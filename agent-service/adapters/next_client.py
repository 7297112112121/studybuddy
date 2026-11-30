"""统一接口内网 client：python→Next 数据面唯一出口（ADR-0034）。

消费统一接口 `{ok}` 判别联合零镜像：成功直取载荷透传 dict，
失败臂以 InternalApiError 原样携带错误码；会话凭据由调用方注入
（Cookie 头透传，见试点轨会话令牌透传裁决），本层不自持身份。
"""

import os
from typing import Any

import httpx

BASE_URL = os.environ.get("NEXT_INTERNAL_URL", "http://127.0.0.1:3000")


class InternalApiError(Exception):
    """统一接口失败臂：错误码原样携带，不翻译不吞。"""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def _fetch_ok_data(path: str, cookie: str, params: dict[str, str]) -> Any:
    """读端点通用形：Cookie 头透传过会话守卫，`{ok:true}` 返回 data 载荷；
    失败臂、传输异常与响应体不可解析均归一 InternalApiError。"""
    try:
        async with httpx.AsyncClient(base_url=BASE_URL, timeout=10.0) as client:
            response = await client.get(path, params=params, headers={"cookie": cookie})
    except httpx.HTTPError:
        raise InternalApiError("LOAD_FAILED") from None
    try:
        payload = response.json()
    except ValueError:
        raise InternalApiError("LOAD_FAILED") from None
    if payload.get("ok") is True:
        return payload["data"]
    raise InternalApiError(str(payload.get("error", "LOAD_FAILED")))


async def fetch_calendar_entries(week: str, cookie: str) -> list[dict[str, Any]]:
    """GET /api/calendar/entries?week=：按周锚（周一）取条目集合。"""
    data = await _fetch_ok_data("/api/calendar/entries", cookie, {"week": week})
    if not isinstance(data, list):
        raise InternalApiError("LOAD_FAILED")
    return data
