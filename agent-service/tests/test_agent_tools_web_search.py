"""agent_tools 联网搜索凭据装配单测(AXY-58):桩面=adapters 取数
(fetch_tool_assembly / platform_credentials)、框架存储凭据解析与
registry 工具工厂,证凭据反查注入 tool_api_key/agent_id 与失败降级
仍装配工具。"""

from types import SimpleNamespace

import pytest

from adapters.next_client import InternalApiError
from adapters import platform_credentials
from tool import agent_tools
from tool.agent_tools import assemble_tools
from tool.registry import InternalToolSpec

AGENT_ID = "agent-1"
USER_ID = "user-1"
SESSION_ID = "session-1"
CREDENTIAL_ID = "cred-web-1"


def _install_assembly(monkeypatch, entries):
    async def fake_fetch(agent_id: str):
        return entries

    monkeypatch.setattr(agent_tools, "fetch_tool_assembly", fake_fetch)


def _install_capturing_factory(monkeypatch):
    captured = {}
    sentinel = object()

    def fake_factory(credential: dict[str, str]):
        captured.update(credential)
        return sentinel

    monkeypatch.setitem(
        agent_tools.INTERNAL_TOOL_REGISTRY,
        "web_search",
        InternalToolSpec(factory=fake_factory, requires_credential=True),
    )
    return captured, sentinel


def _install_storage(monkeypatch, data):
    calls = []

    class FakeStorage:
        async def get_credential(self, owner: str, credential_id: str):
            calls.append((owner, credential_id))
            if data is None:
                return None
            return SimpleNamespace(data=data)

    monkeypatch.setattr(agent_tools, "framework_storage", lambda: FakeStorage())
    return calls


async def test_assemble_tools_injects_resolved_api_key_and_agent_id(monkeypatch):
    _install_assembly(
        monkeypatch,
        [
            {
                "kind": "internal",
                "key": "web_search",
                "credentialId": CREDENTIAL_ID,
            }
        ],
    )
    captured, sentinel = _install_capturing_factory(monkeypatch)
    storage_calls = _install_storage(monkeypatch, {"api_key": "sk-test"})

    async def fake_refs():
        return [("admin-1", CREDENTIAL_ID)]

    monkeypatch.setattr(
        platform_credentials, "fetch_platform_credential_refs", fake_refs
    )

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    assert tools == [sentinel]
    assert captured.get("tool_api_key") == "sk-test"
    assert captured.get("agent_id") == AGENT_ID
    assert storage_calls == [("admin-1", CREDENTIAL_ID)]


async def test_assemble_tools_missing_credential_still_assembles_with_empty_key(
    monkeypatch,
):
    _install_assembly(
        monkeypatch,
        [
            {
                "kind": "internal",
                "key": "web_search",
                "credentialId": CREDENTIAL_ID,
            }
        ],
    )
    captured, sentinel = _install_capturing_factory(monkeypatch)
    _install_storage(monkeypatch, {"api_key": "sk-test"})

    async def fake_refs():
        return []

    monkeypatch.setattr(
        platform_credentials, "fetch_platform_credential_refs", fake_refs
    )

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    assert tools == [sentinel]
    assert captured.get("tool_api_key") == ""
    assert captured.get("agent_id") == AGENT_ID


async def test_assemble_tools_refs_failure_assembles_with_empty_key(monkeypatch):
    _install_assembly(
        monkeypatch,
        [
            {
                "kind": "internal",
                "key": "web_search",
                "credentialId": CREDENTIAL_ID,
            }
        ],
    )
    captured, sentinel = _install_capturing_factory(monkeypatch)

    async def fake_refs():
        raise InternalApiError("LOAD_FAILED")

    monkeypatch.setattr(
        platform_credentials, "fetch_platform_credential_refs", fake_refs
    )

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    assert tools == [sentinel]
    assert captured.get("tool_api_key") == ""
    assert captured.get("agent_id") == AGENT_ID