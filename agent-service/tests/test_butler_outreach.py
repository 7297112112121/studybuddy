"""管家触达域单测(AXY-30):python 薄编排半边——butler_state(管家定位+
属主判定查询)、deliver_hint(HintBlock 投递)与 FastAPI 路由注册(服务级
令牌守卫)。框架存储以 FakeStorage 桩接,投递半边以 monkeypatch 桩接
deliver_to_inbox;端到端真库冒烟归部署期(AXY-29 遗留惯例)。
"""

import asyncio
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import butler_outreach
from butler_outreach import (
    BUTLER_NAME,
    BUTLER_ONBOARDING_HINT,
    butler_state,
    deliver_hint,
    register_butler_outreach,
)


class FakeAgentRecord:
    """框架 AgentRecord 最小形:id 即框架 agent id,name 承担与装配定义
    的映射(与装配机制同词汇)。"""

    def __init__(self, agent_id: str, name: str) -> None:
        self.id = agent_id
        self.data = type("AgentData", (), {"name": name})()


class FakeStorage:
    """框架存储桩:list_agents 按属主返回记录。"""

    def __init__(self, by_owner: dict[str, list[FakeAgentRecord]]) -> None:
        self._by_owner = by_owner
        self.list_agents = AsyncMock(side_effect=self._list_agents)

    async def _list_agents(self, owner_id: str):
        return self._by_owner.get(owner_id, [])


OWNER_ID = "owner-1"
USER_ID = "user-1"
BUTLER_AGENT_ID = "agent-butler-1"
OTHER_AGENT_ID = "agent-other-1"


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


class TestButlerState:
    """butler_state:管家定位 + 属主判定查询(D-08 单真源)。"""

    def test_butler_in_owner_agents(self):
        storage = storage_with()

        agent_id, user_has_agent = asyncio.run(
            butler_state(storage, OWNER_ID, USER_ID)
        )

        assert agent_id == BUTLER_AGENT_ID
        assert user_has_agent is False

    def test_butler_missing(self):
        storage = storage_with(owner_agents=[])

        agent_id, _ = asyncio.run(butler_state(storage, OWNER_ID, USER_ID))

        assert agent_id is None

    def test_user_has_agent(self):
        storage = storage_with(
            user_agents=[FakeAgentRecord(OTHER_AGENT_ID, "我的伙伴")]
        )

        _, user_has_agent = asyncio.run(
            butler_state(storage, OWNER_ID, USER_ID)
        )

        assert user_has_agent is True

    def test_storage_error_bubbles(self):
        storage = storage_with()
        storage.list_agents.side_effect = RuntimeError("db down")

        with pytest.raises(RuntimeError):
            asyncio.run(butler_state(storage, OWNER_ID, USER_ID))


class TestDeliverHint:
    """deliver_hint:管家核验 + HintBlock 载荷 + deliver_to_inbox 接线。"""

    def test_payload_is_hint_block_with_fact_text(self, monkeypatch):
        storage = storage_with()
        delivered = {}

        async def fake_deliver(bus, *, user_id, session_id, agent_id, payload):
            delivered.update(
                user_id=user_id,
                session_id=session_id,
                agent_id=agent_id,
                payload=payload,
            )

        monkeypatch.setattr(butler_outreach, "deliver_to_inbox", fake_deliver)

        asyncio.run(
            deliver_hint(
                storage=storage,
                owner_id=OWNER_ID,
                bus=object(),
                user_id=USER_ID,
                agent_id=BUTLER_AGENT_ID,
                session_id="sess-1",
            )
        )

        assert delivered["user_id"] == USER_ID
        assert delivered["session_id"] == "sess-1"
        assert delivered["agent_id"] == BUTLER_AGENT_ID
        # 载荷为序列化 HintBlock:hint 字段承载代码硬编码事实(裁决 2/10)
        assert delivered["payload"]["hint"] == BUTLER_ONBOARDING_HINT

    def test_agent_not_butler_rejected(self, monkeypatch):
        storage = storage_with(
            owner_agents=[FakeAgentRecord(OTHER_AGENT_ID, "别的角色")]
        )

        async def fake_deliver(*args, **kwargs):
            raise AssertionError("不应触达投递")

        monkeypatch.setattr(butler_outreach, "deliver_to_inbox", fake_deliver)

        with pytest.raises(LookupError):
            asyncio.run(
                deliver_hint(
                    storage=storage,
                    owner_id=OWNER_ID,
                    bus=object(),
                    user_id=USER_ID,
                    agent_id=OTHER_AGENT_ID,
                    session_id="sess-1",
                )
            )


class TestRoutes:
    """路由注册:服务级令牌守卫(x-service-token,与 AGENT_SERVICE_TOKEN
    同源对齐)+ state/deliver 两端点接线。"""

    def make_client(self, monkeypatch, storage=None):
        # 夹具修正:测试环境无 AGENT_SERVICE_TOKEN,SERVICE_TOKEN 为空串
        # 会使合法令牌用例发空头被 fail-closed 拒绝——固定测试令牌对,
        # 断言语义不变(守卫仍拒绝缺失/空值/不匹配)
        monkeypatch.setattr(butler_outreach, "SERVICE_TOKEN", "tok-test-1")
        app = FastAPI()
        store = storage or storage_with()
        register_butler_outreach(app, bus=object(), storage=store, owner_id=OWNER_ID)

        async def fake_deliver(*args, **kwargs):
            return None

        monkeypatch.setattr(butler_outreach, "deliver_to_inbox", fake_deliver)
        return TestClient(app, raise_server_exceptions=False)

    def test_state_requires_service_token(self, monkeypatch):
        client = self.make_client(monkeypatch)

        response = client.get(
            "/internal/butler/state", params={"user_id": USER_ID}
        )

        assert response.status_code == 401

    def test_state_returns_agent_and_flag(self, monkeypatch):
        client = self.make_client(monkeypatch)

        response = client.get(
            "/internal/butler/state",
            params={"user_id": USER_ID},
            headers={"x-service-token": butler_outreach.SERVICE_TOKEN},
        )

        assert response.status_code == 200
        body = response.json()
        assert body["agent_id"] == BUTLER_AGENT_ID
        assert body["user_has_agent"] is False

    def test_deliver_requires_service_token(self, monkeypatch):
        client = self.make_client(monkeypatch)

        response = client.post(
            "/internal/butler/deliver",
            json={
                "user_id": USER_ID,
                "session_id": "sess-1",
                "agent_id": BUTLER_AGENT_ID,
            },
        )

        assert response.status_code == 401

    def test_deliver_returns_delivered(self, monkeypatch):
        client = self.make_client(monkeypatch)

        response = client.post(
            "/internal/butler/deliver",
            json={
                "user_id": USER_ID,
                "session_id": "sess-1",
                "agent_id": BUTLER_AGENT_ID,
            },
            headers={"x-service-token": butler_outreach.SERVICE_TOKEN},
        )

        assert response.status_code == 200
        assert response.json() == {"delivered": True}
