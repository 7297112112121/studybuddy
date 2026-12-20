"""联网搜索工具单测(AXY-58):桩面=adapters.deepseek_search.search_web,
证成功回执/空结果/非法入参/密钥缺失/下游失败降级与审计脱敏。"""

import json
import logging

import pytest

from adapters.deepseek_search import DeepSeekSearchError
from tool import server_web_search
from tool.server_web_search import create_web_search_tool

RESULT = {
    "title": "Python 异步编程教程",
    "url": "https://example.com/python-async",
    "snippet": "摘要短文本",
    "summary": "适合模型阅读的长摘要",
    "site_name": "Example",
    "date": "2026-06-01T00:00:00+00:00",
}
CREDENTIAL = {
    "cookie": "c-1",
    "user_id": "user-1",
    "session_id": "session-1",
    "agent_id": "agent-1",
    "tool_api_key": "sk-test",
}


@pytest.fixture
def search_adapter(monkeypatch):
    state = {"calls": [], "result": [], "raised": None}

    async def fake_search(query: str, api_key: str):
        state["calls"].append((query, api_key))
        if state["raised"] is not None:
            raise state["raised"]
        return state["result"]

    monkeypatch.setattr(server_web_search, "search_web", fake_search)
    return state


def _invoke(tool):
    return tool._func if hasattr(tool, "_func") else tool


def _last_block(chunk) -> str:
    return chunk.content[-1].text


async def test_web_search_success_returns_results_json(search_adapter):
    search_adapter["result"] = [RESULT]
    tool = create_web_search_tool(CREDENTIAL)

    chunk = await _invoke(tool)(query="Python 异步教程")

    assert search_adapter["calls"] == [("Python 异步教程", "sk-test")]
    assert json.loads(_last_block(chunk)) == {"results": [RESULT]}
    assert chunk.state.value == "running"


async def test_web_search_empty_results_says_not_found(search_adapter):
    search_adapter["result"] = []
    tool = create_web_search_tool(CREDENTIAL)

    chunk = await _invoke(tool)(query="冷门技术")

    assert "未找到相关外部资料" in _last_block(chunk)
    assert chunk.state.value == "running"


@pytest.mark.parametrize("query", ["", "   ", "x" * 10001])
async def test_web_search_invalid_query_degrades_without_call(
    search_adapter, query
):
    tool = create_web_search_tool(CREDENTIAL)

    chunk = await _invoke(tool)(query=query)

    assert search_adapter["calls"] == []
    assert "未能查到外部资料" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_web_search_missing_api_key_degrades_without_call(search_adapter):
    credential = {k: v for k, v in CREDENTIAL.items() if k != "tool_api_key"}
    tool = create_web_search_tool(credential)

    chunk = await _invoke(tool)(query="Python 教程")

    assert search_adapter["calls"] == []
    assert "未能查到外部资料" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_web_search_adapter_error_degrades(search_adapter):
    search_adapter["raised"] = DeepSeekSearchError("RATE_LIMITED")
    tool = create_web_search_tool(CREDENTIAL)

    chunk = await _invoke(tool)(query="Python 教程")

    assert "未能查到外部资料" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_web_search_logs_audit_without_key_or_query(
    search_adapter, caplog
):
    search_adapter["result"] = [RESULT]
    tool = create_web_search_tool(CREDENTIAL)

    with caplog.at_level(logging.INFO):
        await _invoke(tool)(query="secret-query-words")

    assert caplog.records
    assert "agent-1" in caplog.text
    assert "user-1" in caplog.text
    assert "sk-test" not in caplog.text
    assert "secret-query-words" not in caplog.text