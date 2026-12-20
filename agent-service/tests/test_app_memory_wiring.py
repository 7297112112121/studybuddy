"""记忆中间件工厂装配单测（AXY-57）：按 agent 记忆开关决定是否追加记忆
中间件；开关关闭/取数失败/中间件构造失败均不阻断对话（BR-08）。
桩面=adapters 取数（fetch_agent_memory_enabled）与中间件构造
（build_memory_middlewares）。预期：新行为用例红（工厂骨架未接线）。"""

import pytest

import app as app_module
from adapters.next_client import InternalApiError

from events.calendar import CalendarEventBridgeMiddleware
from events.classroom import ClassroomEventBridgeMiddleware
from events.plan import PlanEventBridgeMiddleware
from events.quiz import QuizEventBridgeMiddleware

BRIDGE_TYPES = {
    CalendarEventBridgeMiddleware,
    PlanEventBridgeMiddleware,
    ClassroomEventBridgeMiddleware,
    QuizEventBridgeMiddleware,
}


@pytest.fixture
def memory_wiring(monkeypatch):
    state = {
        "enabled": False,
        "fetch_error": None,
        "build_error": None,
        "fetch_calls": [],
        "built_for": [],
        "sentinels": [],
    }

    async def fake_fetch(agent_id: str) -> bool:
        state["fetch_calls"].append(agent_id)
        if state["fetch_error"] is not None:
            raise state["fetch_error"]
        return state["enabled"]

    def fake_build(*, user_id: str, agent_id: str) -> list:
        state["built_for"].append((user_id, agent_id))
        if state["build_error"] is not None:
            raise state["build_error"]
        return list(state["sentinels"])

    monkeypatch.setattr(app_module, "fetch_agent_memory_enabled", fake_fetch)
    monkeypatch.setattr(app_module, "build_memory_middlewares", fake_build)
    return state


async def test_disabled_agent_returns_only_domain_bridges(memory_wiring):
    """开关关闭：不构造记忆中间件，工厂仍返回四域事件桥。"""
    middlewares = await app_module._domain_event_middlewares(
        "user-1", "agent-1", "session-1"
    )

    assert {type(m) for m in middlewares} == BRIDGE_TYPES
    assert memory_wiring["fetch_calls"] == ["agent-1"]
    assert memory_wiring["built_for"] == []


async def test_enabled_agent_appends_memory_middlewares(memory_wiring):
    """开关开启：按 (user_id, agent_id) 构造并追加记忆中间件。"""
    sentinel_a = object()
    sentinel_b = object()
    memory_wiring["enabled"] = True
    memory_wiring["sentinels"] = [sentinel_a, sentinel_b]

    middlewares = await app_module._domain_event_middlewares(
        "user-1", "agent-1", "session-1"
    )

    assert {type(m) for m in middlewares} >= BRIDGE_TYPES
    assert sentinel_a in middlewares and sentinel_b in middlewares
    assert memory_wiring["built_for"] == [("user-1", "agent-1")]


async def test_switch_fetch_failure_degrades_to_disabled(memory_wiring):
    """开关取数失败：留痕并视为关闭，不抛错、不阻断对话。"""
    memory_wiring["enabled"] = True
    memory_wiring["fetch_error"] = InternalApiError("LOAD_FAILED")

    middlewares = await app_module._domain_event_middlewares(
        "user-1", "agent-1", "session-1"
    )

    assert {type(m) for m in middlewares} == BRIDGE_TYPES
    assert memory_wiring["fetch_calls"] == ["agent-1"]
    assert memory_wiring["built_for"] == []


async def test_middleware_build_failure_degrades_to_bridges(memory_wiring):
    """记忆中间件构造失败（如缺 env/客户端异常）：跳过记忆能力，对话继续。"""
    memory_wiring["enabled"] = True
    memory_wiring["build_error"] = RuntimeError("memory config missing")

    middlewares = await app_module._domain_event_middlewares(
        "user-1", "agent-1", "session-1"
    )

    assert {type(m) for m in middlewares} == BRIDGE_TYPES
    assert memory_wiring["built_for"] == [("user-1", "agent-1")]