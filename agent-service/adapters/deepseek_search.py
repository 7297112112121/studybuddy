"""DeepSeek 官方 Search/Fetch HTTP 适配（AXY-58 骨架，实现归
plan_and_implement）：httpx 统一出口（ADR-0038），零镜像 JSON 解析，失败
归一 DeepSeekSearchError；不记录密钥与网页正文。"""

from typing import Any

import httpx

SEARCH_URL = "https://api.deepseek.com/v1/tools/search"
FETCH_URL = "https://api.deepseek.com/v1/tools/fetch"
REQUEST_TIMEOUT_SECONDS = 10.0
MAX_RETRIES = 2
DEFAULT_SEARCH_COUNT = 5
RETRYABLE_STATUS_CODES = frozenset({408, 429, 500, 502, 503, 504})


class DeepSeekSearchError(Exception):
    """DeepSeek 搜索/读取失败：code 为归一错误码。"""

    def __init__(self, code: str) -> None:
        super().__init__(code)
        self.code = code


async def search_web(query: str, api_key: str) -> list[dict[str, Any]]:
    """联网搜索：POST /v1/tools/search，返回 results 列表（空列表即无结果）。"""
    raise NotImplementedError("AXY-58 TODO: search_web")


async def fetch_page(url: str, api_key: str) -> dict[str, str]:
    """文章读取：POST /v1/tools/fetch，返回 title/content（Markdown）。"""
    raise NotImplementedError("AXY-58 TODO: fetch_page")