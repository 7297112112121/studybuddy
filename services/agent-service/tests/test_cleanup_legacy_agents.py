"""存量清理脚本单测(AXY-31,BR-8/EV-04):桩接相邻层(管理员清单取数、
框架存储),证删除判据纯函数、dry-run 不落删、执行臂逐条删除、
fail-closed 门;真库运行归运维执行(dry-run 先行)。
"""

import pytest

from adapters.next_client import InternalApiError
from scripts.cleanup_legacy_agents import (
    BUTLER_NAME,
    plan_cleanup,
    run_cleanup,
)

ADMIN_ID = "admin-root"
USER_ID = "user-1"


def record(owner_id: str, agent_id: str, name: str) -> dict:
    return {"owner_id": owner_id, "agent_id": agent_id, "name": name}


class FakeStorage:
    """框架存储桩面:支持异步上下文与属主作用域删除,记录删除调用。"""

    def __init__(self) -> None:
        self.deleted: list[tuple[str, str]] = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_args) -> None:
        return None

    async def delete_agent(self, user_id: str, agent_id: str) -> bool:
        self.deleted.append((user_id, agent_id))
        return True


@pytest.fixture
def stub_owners(monkeypatch):
    """管理员清单取数桩面:按用例注入清单或失败臂。"""
    state = {"owner_ids": [ADMIN_ID], "raised": None}

    async def fake_fetch():
        if state["raised"] is not None:
            raise state["raised"]
        return state["owner_ids"]

    import scripts.cleanup_legacy_agents as cleanup_legacy_agents

    monkeypatch.setattr(
        cleanup_legacy_agents, "fetch_agent_owner_ids", fake_fetch
    )
    return state


def test_plan_deletes_user_agents_and_butler_keeps_other_admin_agents():
    """判据:非管理员属主全删;管理员属主仅删管家同名项;其余保留。"""
    agents_by_owner = {
        USER_ID: [record(USER_ID, "agt-u1", "我的伙伴")],
        ADMIN_ID: [
            record(ADMIN_ID, "agt-butler", BUTLER_NAME),
            record(ADMIN_ID, "agt-keep", "平台角色甲"),
        ],
    }

    targets = plan_cleanup(agents_by_owner, [ADMIN_ID])

    ids = {item["agent_id"] for item in targets}
    assert ids == {"agt-u1", "agt-butler"}


def test_plan_empty_when_no_user_agents_and_no_butler():
    """无用户自建、无管家 → 清单为空(幂等可重跑)。"""
    agents_by_owner = {
        ADMIN_ID: [record(ADMIN_ID, "agt-keep", "平台角色甲")],
    }

    assert plan_cleanup(agents_by_owner, [ADMIN_ID]) == []


async def test_run_dry_run_lists_without_deleting(stub_owners):
    """dry-run:产出清单但零删除调用(执行前快照纪律)。"""
    storage = FakeStorage()

    import scripts.cleanup_legacy_agents as cleanup_legacy_agents

    async def fake_collect(storage_, owner_ids):
        return {
            USER_ID: [record(USER_ID, "agt-u1", "我的伙伴")],
            ADMIN_ID: [record(ADMIN_ID, "agt-butler", BUTLER_NAME)],
        }

    import unittest.mock as mock

    with mock.patch.object(
        cleanup_legacy_agents, "collect_agents_by_owner", fake_collect
    ):
        targets = await run_cleanup(storage, execute=False)

    assert {item["agent_id"] for item in targets} == {"agt-u1", "agt-butler"}
    assert storage.deleted == []


async def test_run_execute_deletes_each_target(stub_owners):
    """执行臂:逐条经框架存储删除(级联语义归框架,TR-01)。"""
    storage = FakeStorage()

    import scripts.cleanup_legacy_agents as cleanup_legacy_agents

    async def fake_collect(storage_, owner_ids):
        return {
            USER_ID: [record(USER_ID, "agt-u1", "我的伙伴")],
            ADMIN_ID: [record(ADMIN_ID, "agt-butler", BUTLER_NAME)],
        }

    import unittest.mock as mock

    with mock.patch.object(
        cleanup_legacy_agents, "collect_agents_by_owner", fake_collect
    ):
        await run_cleanup(storage, execute=True)

    assert set(storage.deleted) == {
        (USER_ID, "agt-u1"),
        (ADMIN_ID, "agt-butler"),
    }


async def test_run_fail_closed_on_empty_admin_list(stub_owners):
    """fail-closed:管理员清单为空 → 拒绝执行,零删除。"""
    stub_owners["owner_ids"] = []
    storage = FakeStorage()

    with pytest.raises(RuntimeError):
        await run_cleanup(storage, execute=True)

    assert storage.deleted == []


async def test_run_fail_closed_on_owner_fetch_failure(stub_owners):
    """fail-closed:清单取数失败 → 拒绝执行,零删除。"""
    stub_owners["raised"] = InternalApiError("LOAD_FAILED")
    storage = FakeStorage()

    with pytest.raises(InternalApiError):
        await run_cleanup(storage, execute=True)

    assert storage.deleted == []
