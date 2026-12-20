"""DeepSeek 官方 Search/Fetch HTTP 适配（AXY-58）：httpx 统一出口
（ADR-0038），零镜像 JSON 解析，失败归一 DeepSeekSearchError；不记录
密钥与网页正文。"""

import asyncio
from typing import Any

import httpx

SEARCH_URL = "https://api.deepseek.com/v1/tools/search"
FETCH_URL = "https://api.deepseek.com/v1/tools/fetch"
REQUEST_TIMEOUT_SECONDS = 10.0
MAX_RETRIES = 2
DEFAULT_SEARCH_COUNT = 5
RETRY_BACKOFF_SECONDS = 0.5
RETRYABLE_STATUS_CODES = frozenset({408, 429, 500, 502, 503, 504})

_STATUS_ERROR_CODES = {
    400: "BAD_REQUEST",
    401: "UNAUTHORIZED",
    402: "INSUFFICIENT_BALANCE",
    403: "FORBIDDEN",
    404: "NOT_FOUND",
    408: "TIMEOUT",
    413: "PAYLOAD_TOO_LARGE",
    429: "RATE_LIMITED",
}


class DeepSeekSearchError(Exception):
    """DeepSeek 搜索/读取失败：code 为归一错误码。"""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def search_web(query: str, api_key: str) -> list[dict[str, Any]]:
    """联网搜索：POST /v1/tools/search，返回 results 列表（空列表即无结果）。"""
    response = await _post_json(
        SEARCH_URL,
        {"query": query, "count": DEFAULT_SEARCH_COUNT},
        api_key,
    )
    payload = _parse_json(response)
    results = payload.get("results")
    if not isinstance(results, list):
        raise DeepSeekSearchError("INVALID_RESPONSE")
    return [_project_result(item) for item in results]


async def fetch_page(url: str, api_key: str) -> dict[str, str]:
    """文章读取：POST /v1/tools/fetch，返回 title/content（Markdown）。"""
    response = await _post_json(FETCH_URL, {"url": url}, api_key)
    payload = _parse_json(response)
    content = payload.get("content")
    if not isinstance(content, str):
        raise DeepSeekSearchError("INVALID_RESPONSE")
    title = payload.get("title")
    return {
        "title": title if isinstance(title, str) else "",
        "content": content,
    }


async def _post_json(
    url: str, body: dict[str, Any], api_key: str
) -> httpx.Response:
    headers = {"Authorization": f"Bearer {api_key}"}
    try:
        async with httpx.AsyncClient(
            timeout=REQUEST_TIMEOUT_SECONDS
        ) as client:
            for attempt in range(MAX_RETRIES + 1):
                response = await client.post(
                    url, headers=headers, json=body
                )
                if (
                    response.status_code in RETRYABLE_STATUS_CODES
                    and attempt < MAX_RETRIES
                ):
                    await asyncio.sleep(RETRY_BACKOFF_SECONDS * (attempt + 1))
                    continue
                if response.status_code != 200:
                    raise DeepSeekSearchError(
                        _status_error_code(response.status_code)
                    )
                return response
    except httpx.TimeoutException:
        raise DeepSeekSearchError("TIMEOUT") from None
    except httpx.HTTPError:
        raise DeepSeekSearchError("NETWORK_ERROR") from None
    raise DeepSeekSearchError("SERVER_ERROR")


def _status_error_code(status_code: int) -> str:
    if status_code in _STATUS_ERROR_CODES:
        return _STATUS_ERROR_CODES[status_code]
    if 500 <= status_code < 600:
        return "SERVER_ERROR"
    return "BAD_REQUEST"


def _parse_json(response: httpx.Response) -> dict[str, Any]:
    try:
        payload = response.json()
    except ValueError:
        raise DeepSeekSearchError("INVALID_RESPONSE") from None
    if not isinstance(payload, dict):
        raise DeepSeekSearchError("INVALID_RESPONSE")
    return payload


def _project_result(item: Any) -> dict[str, Any]:
    if not isinstance(item, dict):
        raise DeepSeekSearchError("INVALID_RESPONSE")
    date = item.get("date")
    return {
        "title": _text(item.get("title")),
        "url": _text(item.get("url")),
        "snippet": _text(item.get("snippet")),
        "summary": _text(item.get("summary")),
        "site_name": _text(item.get("site_name")),
        "date": date if isinstance(date, str) else None,
    }


def _text(value: Any) -> str:
    return value if isinstance(value, str) else ""