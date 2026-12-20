"""agent 记忆开关取数半边单测（AXY-57）：桩面=fetch_ok_data_service，
证载荷布尔解析、偏离契约归一与上游失败原样上抛。"""

import pytest

from adapters import memory as memory_adapter
from adapters.next_client import InternalApiError


@pytest.fixture
def fetch_stub(monkeypatch):
    state = {"data": {"memoryEnabled": False}, "raised": None, "calls": []}

    async def fake_fetch(path: str, params: dict[str, str] | None = None):
        state["calls"].append((path, params))
        if state["raised"] is not None:
            raise state["raised"]
        return state["data"]

    monkeypatch.setattr(
        memory_adapter, "fetch_ok_data_service", fake_fetch
    )
    return state


async def test_fetch_returns_enabled_flag(fetch_stub):
    """开启态载荷解析为 True，并按 agentId 反查内部端点。"""
    fetch_stub["data"] = {"memoryEnabled": True}

    enabled = await memory_adapter.fetch_agent_memory_enabled("agent-1")

    assert enabled is True
    assert fetch_stub["calls"] == [
        ("/api/internal/agent-memory", {"agentId": "agent-1"})
    ]


async def test_fetch_returns_disabled_flag(fetch_stub):
    """关闭态载荷解析为 False。"""
    fetch_stub["data"] = {"memoryEnabled": False}

    assert await memory_adapter.fetch_agent_memory_enabled("agent-1") is False


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"memoryEnabled": "yes"},
        {"memoryEnabled": None},
        ["true"],
        None,
    ],
)
async def test_fetch_invalid_payload_normalized_to_load_failed(
    fetch_stub, payload
):
    """载荷偏离契约（缺字段/非布尔/非对象）一律归一 LOAD_FAILED。"""
    fetch_stub["data"] = payload

    with pytest.raises(InternalApiError) as exc_info:
        await memory_adapter.fetch_agent_memory_enabled("agent-1")

    assert exc_info.value.code == "LOAD_FAILED"


async def test_fetch_propagates_upstream_error(fetch_stub):
    """内部端点失败臂原样上抛（不改码不吞）。"""
    fetch_stub["raised"] = InternalApiError("UNAUTHORIZED")

    with pytest.raises(InternalApiError) as exc_info:
        await memory_adapter.fetch_agent_memory_enabled("agent-1")

    assert exc_info.value.code == "UNAUTHORIZED"