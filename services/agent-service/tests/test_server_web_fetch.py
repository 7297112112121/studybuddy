"""技术文章读取工具单测(AXY-58):桩面=adapters.deepseek_search.fetch_page,
证成功回执/URL 入参校验/密钥缺失/下游失败降级与审计脱敏。"""

import json
import logging

import pytest

from adapters.deepseek_search import DeepSeekSearchError
from tool import server_web_fetch
from tool.server_web_fetch import create_web_fetch_tool

PAGE = {"title": "教程标题", "content": "# 一级标题\n正文内容"}
CREDENTIAL = {
    "cookie": "c-1",
    "user_id": "user-1",
    "session_id": "session-1",
    "agent_id": "agent-1",
    "tool_api_key": "sk-test",
}


@pytest.fixture
def fetch_adapter(monkeypatch):
    state = {"calls": [], "result": PAGE, "raised": None}

    async def fake_fetch(url: str, api_key: str):
        state["calls"].append((url, api_key))
        if state["raised"] is not None:
            raise state["raised"]
        return state["result"]

    monkeypatch.setattr(server_web_fetch, "fetch_page", fake_fetch)
    return state


def _invoke(tool):
    return tool._func if hasattr(tool, "_func") else tool


def _last_block(chunk) -> str:
    return chunk.content[-1].text


async def test_web_fetch_success_returns_title_and_content(fetch_adapter):
    tool = create_web_fetch_tool(CREDENTIAL)

    chunk = await _invoke(tool)(url="https://example.com/article")

    assert fetch_adapter["calls"] == [
        ("https://example.com/article", "sk-test")
    ]
    assert json.loads(_last_block(chunk)) == PAGE
    assert chunk.state.value == "running"


@pytest.mark.parametrize(
    "url",
    [
        "",
        "not-a-url",
        "ftp://example.com/a",
        "http://user:pass@example.com/a",
        "https://example.com/" + "a" * 8200,
    ],
)
async def test_web_fetch_invalid_url_degrades_without_call(fetch_adapter, url):
    tool = create_web_fetch_tool(CREDENTIAL)

    chunk = await _invoke(tool)(url=url)

    assert fetch_adapter["calls"] == []
    assert "未能查到外部资料" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_web_fetch_missing_api_key_degrades_without_call(fetch_adapter):
    credential = {k: v for k, v in CREDENTIAL.items() if k != "tool_api_key"}
    tool = create_web_fetch_tool(credential)

    chunk = await _invoke(tool)(url="https://example.com/article")

    assert fetch_adapter["calls"] == []
    assert "未能查到外部资料" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_web_fetch_adapter_error_degrades(fetch_adapter):
    fetch_adapter["raised"] = DeepSeekSearchError("NOT_FOUND")
    tool = create_web_fetch_tool(CREDENTIAL)

    chunk = await _invoke(tool)(url="https://example.com/article")

    assert "未能查到外部资料" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_web_fetch_logs_audit_without_key_or_content(
    fetch_adapter, caplog
):
    tool = create_web_fetch_tool(CREDENTIAL)

    with caplog.at_level(logging.INFO):
        await _invoke(tool)(url="https://example.com/secret-path")

    assert caplog.records
    assert "agent-1" in caplog.text
    assert "user-1" in caplog.text
    assert "sk-test" not in caplog.text
    assert "secret-path" not in caplog.text
    assert "# 一级标题" not in caplog.text