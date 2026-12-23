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

# 服务级令牌（无用户上下文的反查鉴权）：与 Next 侧 AGENT_SERVICE_TOKEN
# 同源对齐，dev 单机同 .env 天然一致。
SERVICE_TOKEN = os.environ.get("AGENT_SERVICE_TOKEN", "")

TIMEOUT_SECONDS = 10.0


class InternalApiError(Exception):
    """统一接口失败臂：错误码原样携带，不翻译不吞。"""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def _fetch_json(
    path: str,
    cookie: str,
    params: dict[str, str],
    extra_headers: dict[str, str] | None = None,
    method: str = "GET",
    json_body: Any | None = None,
) -> Any:
    """传输+解析通用形：Cookie 头透传（服务级调用 cookie 为空串不发会话头），
    可选附加头；写通道经 method/json_body 扩展（GET 先例保持默认形）；
    method 分发至对应 httpx 谓词（写请求带 json 载荷），未知方法 ValueError；
    内网数据面显式关闭环境代理（trust_env=False），不受本机环境/系统代理影响；
    传输异常与响应体不可解析均归一 InternalApiError。"""
    if method not in ("GET", "POST", "PUT", "DELETE"):
        raise ValueError(f"不支持的 HTTP 方法：{method}")
    headers: dict[str, str] = {}
    if cookie:
        headers["cookie"] = cookie
    if extra_headers:
        headers.update(extra_headers)
    try:
        async with httpx.AsyncClient(
            base_url=BASE_URL, timeout=TIMEOUT_SECONDS, trust_env=False
        ) as client:
            if method == "GET":
                response = await client.get(path, params=params, headers=headers)
            elif method == "POST":
                response = await client.post(
                    path, params=params, headers=headers, json=json_body
                )
            elif method == "PUT":
                response = await client.put(
                    path, params=params, headers=headers, json=json_body
                )
            else:
                response = await client.delete(path, params=params, headers=headers)
    except httpx.HTTPError:
        raise InternalApiError("LOAD_FAILED") from None
    try:
        return response.json()
    except ValueError:
        raise InternalApiError("LOAD_FAILED") from None


async def post_json(
    path: str,
    cookie: str,
    params: dict[str, str],
    json_body: Any,
    extra_headers: dict[str, str] | None = None,
) -> Any:
    """统一接口写端点 POST 通用形。"""
    return await _fetch_json(
        path,
        cookie,
        params,
        extra_headers,
        method="POST",
        json_body=json_body,
    )


async def put_json(
    path: str,
    cookie: str,
    params: dict[str, str],
    json_body: Any,
    extra_headers: dict[str, str] | None = None,
) -> Any:
    """统一接口写端点 PUT 通用形。"""
    return await _fetch_json(
        path,
        cookie,
        params,
        extra_headers,
        method="PUT",
        json_body=json_body,
    )


async def delete_json(
    path: str,
    cookie: str,
    params: dict[str, str],
    extra_headers: dict[str, str] | None = None,
) -> Any:
    """统一接口写端点 DELETE 通用形。"""
    return await _fetch_json(path, cookie, params, extra_headers, method="DELETE")


def _ok_data(payload: Any) -> Any:
    """`{ok}` 判别联合解码：ok 臂取 data 载荷，失败臂原样带码。"""
    if payload.get("ok") is True:
        return payload["data"]
    raise InternalApiError(str(payload.get("error", "LOAD_FAILED")))


def ensure_ok(payload: Any) -> None:
    """`{ok}` 判别联合成功臂校验（无载荷写端点用）：ok 臂放行，失败臂
    原样带码。"""
    if payload.get("ok") is not True:
        raise InternalApiError(str(payload.get("error", "LOAD_FAILED")))


async def fetch_ok_data(path: str, cookie: str, params: dict[str, str]) -> Any:
    """统一接口读端点通用形（用户 cookie 透传）：`{ok:true}` 返回 data
    载荷，失败臂原样带码。"""
    return _ok_data(await _fetch_json(path, cookie, params))


async def fetch_ok_data_service(
    path: str, params: dict[str, str] | None = None
) -> Any:
    """统一接口读端点服务级通用形（无用户上下文，凭服务令牌头鉴权）：
    `{ok:true}` 返回 data 载荷，失败臂原样带码；可选查询参数
    （如按 agent 反查工具装配清单）。"""
    return _ok_data(
        await _fetch_json(path, "", params or {}, {"x-service-token": SERVICE_TOKEN})
    )


async def fetch_json(path: str, cookie: str, params: dict[str, str]) -> Any:
    """非统一接口端点的原始 JSON 读取（载荷形断言归资源半边）。"""
    return await _fetch_json(path, cookie, params)
