"""统一接口内网 client 通用切面：python→Next 数据面唯一出口（ADR-0034）。

传输+解析归 `_fetch_json` 通用形；统一接口 `{ok}` 判别联合零镜像解码归
`fetch_ok_data`，非统一接口端点（如 better-auth 会话端点）用 `fetch_json`。
失败臂以 InternalApiError 原样携带错误码；会话凭据由调用方注入（Cookie
头透传，见试点轨会话令牌透传裁决），本层不自持身份。资源半边（路径/
参数/载荷形断言）归同包资源文件，只认本层通用形，不自行发 HTTP。
"""

import os
from typing import Any

import httpx

BASE_URL = os.environ.get("NEXT_INTERNAL_URL", "http://127.0.0.1:3000")

TIMEOUT_SECONDS = 10.0


class InternalApiError(Exception):
    """统一接口失败臂：错误码原样携带，不翻译不吞。"""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def _fetch_json(path: str, cookie: str, params: dict[str, str]) -> Any:
    """传输+解析通用形：Cookie 头透传，传输异常与响应体不可解析均归一
    InternalApiError。"""
    try:
        async with httpx.AsyncClient(
            base_url=BASE_URL, timeout=TIMEOUT_SECONDS
        ) as client:
            response = await client.get(path, params=params, headers={"cookie": cookie})
    except httpx.HTTPError:
        raise InternalApiError("LOAD_FAILED") from None
    try:
        return response.json()
    except ValueError:
        raise InternalApiError("LOAD_FAILED") from None


async def fetch_ok_data(path: str, cookie: str, params: dict[str, str]) -> Any:
    """统一接口读端点通用形：`{ok:true}` 返回 data 载荷，失败臂原样带码。"""
    payload = await _fetch_json(path, cookie, params)
    if payload.get("ok") is True:
        return payload["data"]
    raise InternalApiError(str(payload.get("error", "LOAD_FAILED")))


async def fetch_json(path: str, cookie: str, params: dict[str, str]) -> Any:
    """非统一接口端点的原始 JSON 读取（载荷形断言归资源半边）。"""
    return await _fetch_json(path, cookie, params)
