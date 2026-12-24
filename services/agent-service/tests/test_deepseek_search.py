"""DeepSeek 官方 Search/Fetch HTTP 适配单测(AXY-58,桩面=httpx.AsyncClient,
不真实联网):请求形/响应投影/重试边界/错误码归一。"""

import httpx
import pytest

from adapters import deepseek_search
from adapters.deepseek_search import DeepSeekSearchError

RAW_RESULT = {
    "rerank_score": 2.1,
    "title": "Python 异步编程教程",
    "url": "https://example.com/python-async",
    "snippet": "摘要短文本",
    "summary": "适合模型阅读的长摘要",
    "content": "",
    "site_name": "Example",
    "site_icon": "https://example.com/favicon.ico",
    "date": "2026-06-01T00:00:00+00:00",
    "authority": 3,
}
PROJECTED_RESULT = {
    "title": "Python 异步编程教程",
    "url": "https://example.com/python-async",
    "snippet": "摘要短文本",
    "summary": "适合模型阅读的长摘要",
    "site_name": "Example",
    "date": "2026-06-01T00:00:00+00:00",
}


class FakeResponse:
    def __init__(self, status_code: int, payload=None, json_error=None):
        self.status_code = status_code
        self._payload = payload
        self._json_error = json_error

    def json(self):
        if self._json_error is not None:
            raise self._json_error
        return self._payload


class FakeAsyncClient:
    def __init__(self, items):
        self.items = list(items)
        self.calls = []
        self.init_kwargs = {}

    def __call__(self, *args, **kwargs):
        self.init_kwargs = kwargs
        return self

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args):
        return False

    async def post(self, url, *, headers=None, json=None):
        self.calls.append({"url": url, "headers": headers, "json": json})
        item = self.items.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


def _install(monkeypatch, items) -> FakeAsyncClient:
    fake = FakeAsyncClient(items)
    monkeypatch.setattr(deepseek_search.httpx, "AsyncClient", fake)
    return fake


async def test_search_web_success_projects_results(monkeypatch):
    fake = _install(monkeypatch, [FakeResponse(200, {"results": [RAW_RESULT]})])

    results = await deepseek_search.search_web("Python 异步教程", "sk-test")

    assert results == [PROJECTED_RESULT]
    assert fake.calls == [
        {
            "url": deepseek_search.SEARCH_URL,
            "headers": {"Authorization": "Bearer sk-test"},
            "json": {
                "query": "Python 异步教程",
                "count": deepseek_search.DEFAULT_SEARCH_COUNT,
            },
        }
    ]
    assert fake.init_kwargs.get("timeout") == deepseek_search.REQUEST_TIMEOUT_SECONDS


async def test_fetch_page_success_returns_title_and_content(monkeypatch):
    fake = _install(
        monkeypatch,
        [FakeResponse(200, {"title": "文章标题", "content": "# 正文\n内容"})],
    )

    page = await deepseek_search.fetch_page("https://example.com/a", "sk-test")

    assert page == {"title": "文章标题", "content": "# 正文\n内容"}
    assert fake.calls == [
        {
            "url": deepseek_search.FETCH_URL,
            "headers": {"Authorization": "Bearer sk-test"},
            "json": {"url": "https://example.com/a"},
        }
    ]


async def test_search_web_retries_retryable_status_then_succeeds(monkeypatch):
    fake = _install(
        monkeypatch,
        [
            FakeResponse(429, {"error": {"message": "rate"}}),
            FakeResponse(200, {"results": [RAW_RESULT]}),
        ],
    )

    results = await deepseek_search.search_web("教程", "sk-test")

    assert results == [PROJECTED_RESULT]
    assert len(fake.calls) == 2


async def test_search_web_retry_exhausted_maps_server_error(monkeypatch):
    fake = _install(
        monkeypatch,
        [
            FakeResponse(500, {"error": {"message": "boom"}}),
            FakeResponse(503, {"error": {"message": "boom"}}),
            FakeResponse(502, {"error": {"message": "boom"}}),
        ],
    )

    with pytest.raises(DeepSeekSearchError) as exc_info:
        await deepseek_search.search_web("教程", "sk-test")

    assert exc_info.value.code == "SERVER_ERROR"
    assert len(fake.calls) == 3


@pytest.mark.parametrize(
    ("status_code", "expected_code"),
    [
        (400, "BAD_REQUEST"),
        (401, "UNAUTHORIZED"),
        (402, "INSUFFICIENT_BALANCE"),
        (403, "FORBIDDEN"),
        (404, "NOT_FOUND"),
        (413, "PAYLOAD_TOO_LARGE"),
    ],
)
async def test_non_retryable_status_maps_without_retry(
    monkeypatch, status_code, expected_code
):
    fake = _install(monkeypatch, [FakeResponse(status_code, {})])

    with pytest.raises(DeepSeekSearchError) as exc_info:
        await deepseek_search.search_web("教程", "sk-test")

    assert exc_info.value.code == expected_code
    assert len(fake.calls) == 1


async def test_timeout_maps_timeout_code(monkeypatch):
    fake = _install(monkeypatch, [httpx.ReadTimeout("slow")])

    with pytest.raises(DeepSeekSearchError) as exc_info:
        await deepseek_search.search_web("教程", "sk-test")

    assert exc_info.value.code == "TIMEOUT"
    assert len(fake.calls) == 1


async def test_network_error_maps_network_code(monkeypatch):
    fake = _install(monkeypatch, [httpx.ConnectError("down")])

    with pytest.raises(DeepSeekSearchError) as exc_info:
        await deepseek_search.fetch_page("https://example.com/a", "sk-test")

    assert exc_info.value.code == "NETWORK_ERROR"
    assert len(fake.calls) == 1


@pytest.mark.parametrize(
    "response",
    [
        FakeResponse(200, {"results": "not-a-list"}),
        FakeResponse(200, json_error=ValueError("bad json")),
    ],
)
async def test_search_invalid_response_maps_invalid_response(monkeypatch, response):
    _install(monkeypatch, [response])

    with pytest.raises(DeepSeekSearchError) as exc_info:
        await deepseek_search.search_web("教程", "sk-test")

    assert exc_info.value.code == "INVALID_RESPONSE"


async def test_fetch_invalid_response_maps_invalid_response(monkeypatch):
    _install(monkeypatch, [FakeResponse(200, {"title": "缺正文"})])

    with pytest.raises(DeepSeekSearchError) as exc_info:
        await deepseek_search.fetch_page("https://example.com/a", "sk-test")

    assert exc_info.value.code == "INVALID_RESPONSE"