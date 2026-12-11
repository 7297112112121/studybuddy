"""真话门控单测(AXY-30,BR-04/D-04):管家在用户未创建伙伴期间仅装配
查询类工具。should_gate_butler 判定与 assemble_tools 门控过滤场景——
内部工具按注册表 gate 词汇过滤,mcp 工具默认按个性化事务类(门关闭时
不装配);判定失败按门关处理(宁缺毋滥,AC-4 优先)。装配链既有场景
(P1–P4)归 test_agent_tools,本文件只证门控维度。
"""

import asyncio
from unittest.mock import AsyncMock

import pytest

import tool.agent_tools as agent_tools
from tool.agent_tools import assemble_tools, should_gate_butler
from tool.registry import INTERNAL_TOOL_REGISTRY


class FakeAgentRecord:
    def __init__(self, agent_id: str, name: str) -> None:
        self.id = agent_id
        self.data = type("AgentData", (), {"name": name})()


OWNER_ID = "owner-1"
USER_ID = "user-1"
BUTLER_AGENT_ID = "agent-butler-1"
OTHER_AGENT_ID = "agent-other-1"
BUTLER_NAME = "爱学伴角色管家"


class FakeStorage:
    def __init__(self, by_owner: dict[str, list[FakeAgentRecord]]) -> None:
        self._by_owner = by_owner
        self.list_agents = AsyncMock(side_effect=self._list_agents)

    async def _list_agents(self, owner_id: str):
        return self._by_owner.get(owner_id, [])


def storage_with(
    owner_agents: list[FakeAgentRecord] | None = None,
    user_agents: list[FakeAgentRecord] | None = None,
) -> FakeStorage:
    return FakeStorage(
        {
            OWNER_ID: owner_agents
            if owner_agents is not None
            else [FakeAgentRecord(BUTLER_AGENT_ID, BUTLER_NAME)],
            USER_ID: user_agents if user_agents is not None else [],
        }
    )


class TestShouldGateButler:
    @pytest.fixture(autouse=True)
    def owner_env(self, monkeypatch):
        # 夹具环境对齐:本组用例前提=属主已配置且名单内含管家
        # (与生产部署一致);环境变量未配置语义属装配降级,不在本组覆盖
        monkeypatch.setenv("PLATFORM_AGENT_OWNER_ID", OWNER_ID)

    def test_butler_and_user_without_agent_gated(self):
        assert asyncio.run(should_gate_butler(storage_with(), BUTLER_AGENT_ID, USER_ID)) is True

    def test_butler_and_user_with_agent_open(self):
        storage = storage_with(
            user_agents=[FakeAgentRecord(OTHER_AGENT_ID, "我的伙伴")]
        )
        assert asyncio.run(should_gate_butler(storage, BUTLER_AGENT_ID, USER_ID)) is False

    def test_non_butler_agent_open(self):
        assert asyncio.run(should_gate_butler(storage_with(), OTHER_AGENT_ID, USER_ID)) is False

    def test_storage_error_fails_closed(self):
        storage = storage_with()
        storage.list_agents.side_effect = RuntimeError("db down")

        assert asyncio.run(should_gate_butler(storage, BUTLER_AGENT_ID, USER_ID)) is True


class TestRegistryGateVocabulary:
    def test_registry_entries_carry_gate(self):
        # 注册表条目带 gate 词汇:query=查询类(门关时保留),其余被门
        for key, spec in INTERNAL_TOOL_REGISTRY.items():
            assert spec.gate in ("query", "transactional"), key

    def test_position_list_is_query_tool(self):
        assert INTERNAL_TOOL_REGISTRY["position_list"].gate == "query"

    def test_calendar_query_is_transactional(self):
        assert INTERNAL_TOOL_REGISTRY["calendar_query"].gate == "transactional"


class TestAssembleToolsGate:
    """assemble_tools 门控过滤:管家门关时仅保留查询类;门开时全量。"""

    def run_assemble(self, monkeypatch, storage, entries):
        # 夹具环境对齐:门控判定前提=属主已配置(与生产部署一致)
        monkeypatch.setenv("PLATFORM_AGENT_OWNER_ID", OWNER_ID)
        monkeypatch.setattr(agent_tools, "framework_storage", lambda: storage)
        monkeypatch.setattr(agent_tools, "fetch_tool_assembly", AsyncMock(return_value=entries))
        return asyncio.run(assemble_tools(USER_ID, BUTLER_AGENT_ID, "sess-1"))

    def test_gated_butler_keeps_query_only(self, monkeypatch):
        storage = storage_with()
        entries = [
            {"kind": "internal", "key": "position_list", "name": "角色查询"},
            {"kind": "internal", "key": "calendar_query", "name": "日程查询"},
        ]

        tools = self.run_assemble(monkeypatch, storage, entries)

        assert len(tools) == 1

    def test_open_butler_keeps_all(self, monkeypatch):
        storage = storage_with(
            user_agents=[FakeAgentRecord(OTHER_AGENT_ID, "我的伙伴")]
        )
        entries = [
            {"kind": "internal", "key": "position_list", "name": "角色查询"},
            {"kind": "internal", "key": "calendar_query", "name": "日程查询"},
        ]

        tools = self.run_assemble(monkeypatch, storage, entries)

        assert len(tools) == 2

    def test_gated_butler_drops_mcp_entries(self, monkeypatch):
        storage = storage_with()
        entries = [
            {"kind": "internal", "key": "position_list", "name": "角色查询"},
            {"kind": "mcp", "name": "某mcp工具", "connectionConfig": {}},
        ]

        tools = self.run_assemble(monkeypatch, storage, entries)

        assert len(tools) == 1
