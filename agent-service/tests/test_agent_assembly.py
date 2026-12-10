"""平台级角色启动装配场景单测(场景编号对照
product_design 场景建模与测试先行步骤《场景测试用例表》,AXY-29)。

桩接边界(ADR-0040):框架存储(StorageBase)为桩面,agent_assembly
模块常量(定义清单)可按用例覆盖;monkeypatch 逐例隔离自动还原。全部
断言预留,预期全红——等待 assemble_platform_agents /
run_startup_assembly 实现(设计期空壳 NotImplementedError)。

场景覆盖:
- S1   启动装配:缺失创建(applied)/同名接管跳过(不重复创建,BR-03)
- X1   装配执行失败:AssemblyError 阻塞启动,报错含逐条明细(D-06)
- X2   对账失败:存量角色无定义接管 / 定义清单自身冲突 → 中止(BR-04)
- D-1  属主降级:属主 id 环境变量未配置 → 跳过装配返回 None(2026-12-11 裁决)
"""

import pytest

from agentscope.app.storage._model._agent import AgentData, AgentRecord

import agent_assembly
from agent_assembly import (
    AssemblyError,
    PlatformAgentDefinition,
    assemble_platform_agents,
    run_startup_assembly,
)

OWNER_ID = "root-admin-1"


class FakeStorage:
    """框架存储桩面:只承载装配用到的 agent 半边,记录调用与异常注入。"""

    def __init__(self, records: list[AgentRecord] | None = None) -> None:
        self.records = list(records or [])
        self.upsert_calls: list[tuple[str, AgentRecord]] = []
        self.list_error: Exception | None = None
        self.upsert_error: Exception | None = None

    async def list_agents(self, user_id: str) -> list[AgentRecord]:
        if self.list_error is not None:
            raise self.list_error
        return [r for r in self.records if r.user_id == user_id]

    async def upsert_agent(self, user_id: str, agent_record: AgentRecord) -> str:
        if self.upsert_error is not None:
            raise self.upsert_error
        self.upsert_calls.append((user_id, agent_record))
        self.records.append(agent_record)
        return agent_record.data.id


def make_record(name: str, agent_id: str = "agent-1") -> AgentRecord:
    return AgentRecord(user_id=OWNER_ID, data=AgentData(id=agent_id, name=name))


BUTLER = PlatformAgentDefinition(
    definition_key="butler", name="爱学伴角色管家", system_prompt=""
)


@pytest.fixture
def definitions(monkeypatch):
    """定义清单桩面:默认管家单条,可按用例覆盖(state["_set"] 重设)。"""
    state: dict = {"entries": (BUTLER,)}

    def _set(*entries: PlatformAgentDefinition) -> None:
        state["entries"] = entries
        monkeypatch.setattr(
            agent_assembly, "PLATFORM_AGENT_DEFINITIONS", entries
        )

    state["_set"] = _set
    monkeypatch.setattr(
        agent_assembly, "PLATFORM_AGENT_DEFINITIONS", state["entries"]
    )
    return state


@pytest.fixture
def storage():
    return FakeStorage()


async def test_s1a_missing_definition_creates_agent(storage, definitions):
    """S1 缺失创建:属主名下无同名实例,经存储创建并计入 applied。"""
    report = await assemble_platform_agents(storage, OWNER_ID)

    assert report.applied == ("butler",)
    assert report.skipped == ()
    assert len(storage.upsert_calls) == 1
    assert storage.upsert_calls[0][0] == OWNER_ID
    assert storage.upsert_calls[0][1].data.name == "爱学伴角色管家"


async def test_s1b_existing_payload_skips_and_never_recreates(
    storage, definitions
):
    """S1/BR-03 接管跳过:属主名下已有同名 agent payload,不重复创建
    (upsert 零调用),计入 skipped——重启重复创建被此用例锁死。"""
    storage.records.append(make_record("爱学伴角色管家"))

    report = await assemble_platform_agents(storage, OWNER_ID)

    assert report.applied == ()
    assert report.skipped == ("butler",)
    assert storage.upsert_calls == []


async def test_s1c_partial_state_applies_only_missing(storage, definitions):
    """S1 混合状态:同名已存在跳过,其余缺失创建,互不影响。"""
    storage.records.append(make_record("爱学伴角色管家"))
    definitions["_set"](
        BUTLER,
        PlatformAgentDefinition(
            definition_key="mentor", name="学业导师", system_prompt=""
        ),
    )

    report = await assemble_platform_agents(storage, OWNER_ID)

    assert report.applied == ("mentor",)
    assert report.skipped == ("butler",)
    assert len(storage.upsert_calls) == 1


async def test_x1a_storage_failure_blocks_with_detail(storage, definitions):
    """X1/D-06 装配失败阻塞启动:存储异常抛 AssemblyError,报错含
    定义键、阶段与底层原因明细。"""
    storage.upsert_error = RuntimeError("db unreachable")

    with pytest.raises(AssemblyError) as excinfo:
        await assemble_platform_agents(storage, OWNER_ID)

    failures = excinfo.value.failures
    assert len(failures) == 1
    assert failures[0].definition_key == "butler"
    assert failures[0].stage == "create"
    assert "db unreachable" in failures[0].reason


async def test_x1b_multiple_failures_aggregated(monkeypatch, definitions):
    """X1 多条定义失败全部聚合进一次 AssemblyError,不首错即断。"""
    storage = FakeStorage()
    storage.list_error = RuntimeError("storage down")
    definitions["_set"](
        BUTLER,
        PlatformAgentDefinition(
            definition_key="mentor", name="学业导师", system_prompt=""
        ),
    )

    with pytest.raises(AssemblyError) as excinfo:
        await assemble_platform_agents(storage, OWNER_ID)

    assert len(excinfo.value.failures) == 2
    assert {f.definition_key for f in excinfo.value.failures} == {
        "butler",
        "mentor",
    }


async def test_x2a_untaken_existing_role_blocks(storage, definitions):
    """X2/BR-04 对账失败:存量平台角色不在定义清单中(无定义接管)→
    装配中止,存量清单保留原样(零写入)。"""
    storage.records.append(make_record("历史遗留角色"))

    with pytest.raises(AssemblyError) as excinfo:
        await assemble_platform_agents(storage, OWNER_ID)

    failures = excinfo.value.failures
    assert any(f.stage == "reconcile" for f in failures)
    assert any("历史遗留角色" in f.reason for f in failures)
    assert storage.upsert_calls == []


async def test_x2b_duplicate_names_in_definitions_block(
    storage, definitions
):
    """X2 定义清单自身冲突:名称重复(映射锚点歧义)→ 装配中止。"""
    definitions["_set"](
        BUTLER,
        PlatformAgentDefinition(
            definition_key="butler-alias", name="爱学伴角色管家", system_prompt=""
        ),
    )

    with pytest.raises(AssemblyError):
        await assemble_platform_agents(storage, OWNER_ID)

    assert storage.upsert_calls == []


async def test_d1_owner_unconfigured_degrades_skipping_assembly(storage):
    """D-1 属主降级:属主 id 环境变量未配置(空)→ 跳过装配返回 None,
    服务照常启动(2026-12-11 裁决);装配与存储零接触。"""

    result = await run_startup_assembly(storage, None)

    assert result is None
    assert storage.upsert_calls == []


async def test_d2_owner_configured_runs_assembly(storage, definitions):
    """D-1 对照臂:属主 id 已配置 → 正常执行装配,失败仍阻塞。"""

    result = await run_startup_assembly(storage, OWNER_ID)

    assert result is not None
    assert result.applied == ("butler",)
