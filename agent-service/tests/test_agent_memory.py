"""agent 长期记忆域单测（AXY-57）：首轮 ≥24h 判定、首轮固定注入、中间件
装配参数与账号清除编排。桩面为 mem0 客户端与最近对话时间存储，框架
事件用真实公开类型构造。预期：新行为用例红（骨架占位），等待实现。"""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

import memory.agent_memory as agent_memory
from memory.agent_memory import (
    FirstTurnMemoryMiddleware,
    PurgeMemoryRequest,
    build_memory_middlewares,
    is_gap_elapsed,
    purge_memory_endpoint,
    purge_user_memory,
)

from agentscope.event import ReplyStartEvent
from agentscope.message import AssistantMsg, HintBlock, UserMsg


class FakeMem0Client:
    """mem0 客户端桩：记录 get_all/delete_all 调用并可注入异常。"""

    def __init__(self, results=None, raised=None):
        self.results = results or []
        self.raised = raised
        self.get_all_calls = []
        self.delete_all_calls = []

    async def search(self, query, **kwargs):
        return {"results": []}

    async def add(self, messages, **kwargs):
        return {"results": []}

    async def get_all(self, **kwargs):
        self.get_all_calls.append(kwargs)
        if self.raised is not None:
            raise self.raised
        return {"results": self.results}

    async def delete_all(self, user_id=None, **kwargs):
        self.delete_all_calls.append(user_id)
        if self.raised is not None:
            raise self.raised
        return {"results": []}


def fake_agent():
    return SimpleNamespace(state=SimpleNamespace(context=[]))


def reply_events():
    return [
        ReplyStartEvent(session_id="sess-1", reply_id="reply-1", name="assistant"),
        AssistantMsg(name="assistant", content="你好呀"),
    ]


async def collect(middleware, agent, inputs):
    async def next_handler(**kwargs):
        for event in reply_events():
            yield event

    return [
        item
        async for item in middleware.on_reply(
            agent, {"inputs": inputs}, next_handler
        )
    ]


def test_is_gap_elapsed_boundary():
    """无记录与满 24h 视为首轮；差一秒不足 24h 不视为首轮。"""
    now = datetime(2026, 12, 20, 12, 0, 0, tzinfo=timezone.utc)

    assert is_gap_elapsed(None, now) is True
    assert is_gap_elapsed(now - timedelta(hours=24), now) is True
    assert is_gap_elapsed(now - timedelta(hours=23, minutes=59), now) is False
    assert is_gap_elapsed(now - timedelta(days=2), now) is True


def test_build_memory_middlewares_passes_static_control_config(monkeypatch):
    """装配返回内建 static_control + 首轮中间件，作用域按 (user, agent)。"""
    fake_client = FakeMem0Client()
    captured = {}

    class FakeBuiltin:
        def __init__(self, **kwargs):
            captured["builtin"] = kwargs

    class FakeFirst:
        def __init__(self, **kwargs):
            captured["first"] = kwargs

    monkeypatch.setattr(agent_memory, "get_memory_client", lambda: fake_client)
    monkeypatch.setattr(agent_memory, "Mem0Middleware", FakeBuiltin)
    monkeypatch.setattr(agent_memory, "FirstTurnMemoryMiddleware", FakeFirst)

    middlewares = build_memory_middlewares(user_id="user-1", agent_id="agent-1")

    assert len(middlewares) == 2
    assert captured["builtin"]["user_id"] == "user-1"
    assert captured["builtin"]["agent_id"] == "agent-1"
    assert captured["builtin"]["client"] is fake_client
    assert captured["builtin"]["mode"] == "static_control"
    assert captured["builtin"]["top_k"] == 5
    assert captured["builtin"]["await_write"] is True
    assert captured["builtin"]["scope_search_by_agent"] is True
    assert captured["first"]["client"] is fake_client
    assert captured["first"]["user_id"] == "user-1"
    assert captured["first"]["agent_id"] == "agent-1"


async def test_first_turn_injects_recent_memories_after_24h(monkeypatch):
    """间隔 ≥24h：按 (user, agent) 取最近记忆并以 HintBlock 注入后更新最近对话时间。"""
    client = FakeMem0Client(
        results=[
            {"memory": "喜欢喝红茶", "updated_at": "2026-12-18T10:00:00Z"},
            {"memory": "养了一只猫", "updated_at": "2026-12-19T10:00:00Z"},
        ]
    )
    touched = []

    async def fake_is_first_turn(user_id, agent_id, *, now=None):
        return True

    async def fake_touch(user_id, agent_id, *, now=None):
        touched.append((user_id, agent_id))

    monkeypatch.setattr(agent_memory, "is_first_turn", fake_is_first_turn)
    monkeypatch.setattr(agent_memory, "touch_last_seen", fake_touch)
    middleware = FirstTurnMemoryMiddleware(
        client=client, user_id="user-1", agent_id="agent-1", top_k=5
    )
    agent = fake_agent()

    events = await collect(
        middleware,
        agent,
        UserMsg(name="user", content="在吗"),
    )

    assert len(events) == 2
    assert client.get_all_calls == [
        {"filters": {"user_id": "user-1", "agent_id": "agent-1"}, "top_k": 5}
    ]
    assert len(agent.state.context) == 1
    injected = agent.state.context[0]
    assert injected.name == "memory"
    blocks = injected.content
    assert len(blocks) == 1
    assert isinstance(blocks[0], HintBlock)
    hint_text = blocks[0].hint if isinstance(blocks[0].hint, str) else str(blocks[0].hint)
    assert "养了一只猫" in hint_text
    assert "喜欢喝红茶" in hint_text
    assert touched == [("user-1", "agent-1")]


async def test_first_turn_skips_injection_within_24h(monkeypatch):
    """间隔不足 24h：不取最近记忆、不注入，仍更新最近对话时间。"""
    client = FakeMem0Client(results=[{"memory": "喜欢喝红茶"}])
    touched = []

    async def fake_is_first_turn(user_id, agent_id, *, now=None):
        return False

    async def fake_touch(user_id, agent_id, *, now=None):
        touched.append((user_id, agent_id))

    monkeypatch.setattr(agent_memory, "is_first_turn", fake_is_first_turn)
    monkeypatch.setattr(agent_memory, "touch_last_seen", fake_touch)
    middleware = FirstTurnMemoryMiddleware(
        client=client, user_id="user-1", agent_id="agent-1"
    )
    agent = fake_agent()

    await collect(middleware, agent, "在吗")

    assert client.get_all_calls == []
    assert agent.state.context == []
    assert touched == [("user-1", "agent-1")]


async def test_first_turn_get_all_failure_degrades_without_blocking(monkeypatch):
    """最近记忆取数失败：不注入不中断回复，仍更新最近对话时间。"""
    client = FakeMem0Client(raised=RuntimeError("mem0 down"))
    touched = []

    async def fake_is_first_turn(user_id, agent_id, *, now=None):
        return True

    async def fake_touch(user_id, agent_id, *, now=None):
        touched.append((user_id, agent_id))

    monkeypatch.setattr(agent_memory, "is_first_turn", fake_is_first_turn)
    monkeypatch.setattr(agent_memory, "touch_last_seen", fake_touch)
    middleware = FirstTurnMemoryMiddleware(
        client=client, user_id="user-1", agent_id="agent-1"
    )
    agent = fake_agent()

    events = await collect(middleware, agent, "在吗")

    assert len(events) == 2
    assert agent.state.context == []
    assert touched == [("user-1", "agent-1")]


async def test_purge_user_memory_deletes_all_and_clears_last_seen(monkeypatch):
    """按账号清除：调 mem0 delete_all(user_id) 并清最近对话时间。"""
    client = FakeMem0Client()
    cleared = []

    async def fake_clear_last_seen(user_id):
        cleared.append(user_id)

    monkeypatch.setattr(agent_memory, "get_memory_client", lambda: client)
    monkeypatch.setattr(agent_memory, "clear_last_seen", fake_clear_last_seen)

    await purge_user_memory("user-1")

    assert client.delete_all_calls == ["user-1"]
    assert cleared == ["user-1"]


async def test_purge_endpoint_rejects_missing_or_wrong_token(monkeypatch):
    """清除端点：缺失/错误服务令牌归一 401 且不触达清除。"""
    monkeypatch.setenv("AGENT_SERVICE_TOKEN", "secret")
    called = []

    async def fake_purge(user_id):
        called.append(user_id)

    monkeypatch.setattr(agent_memory, "purge_user_memory", fake_purge)

    with pytest.raises(HTTPException) as exc_info:
        await purge_memory_endpoint(
            PurgeMemoryRequest(userId="user-1"), x_service_token="wrong"
        )

    assert exc_info.value.status_code == 401
    assert called == []


async def test_purge_endpoint_success_and_failure_mapping(monkeypatch):
    """清除端点：令牌正确返回成功；清除异常归一 503 且不静默成功。"""
    monkeypatch.setenv("AGENT_SERVICE_TOKEN", "secret")
    called = []

    async def fake_purge(user_id):
        called.append(user_id)

    monkeypatch.setattr(agent_memory, "purge_user_memory", fake_purge)

    result = await purge_memory_endpoint(
        PurgeMemoryRequest(userId="user-1"), x_service_token="secret"
    )
    assert result == {"ok": True}
    assert called == ["user-1"]

    async def failing_purge(user_id):
        raise RuntimeError("db down")

    monkeypatch.setattr(agent_memory, "purge_user_memory", failing_purge)
    with pytest.raises(HTTPException) as exc_info:
        await purge_memory_endpoint(
            PurgeMemoryRequest(userId="user-1"), x_service_token="secret"
        )
    assert exc_info.value.status_code == 503