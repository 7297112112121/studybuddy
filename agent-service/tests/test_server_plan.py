"""计划写工具工厂场景单测(七工具:查询/创建/计划内新建/收纳/重命名/移出/
删除,P-01~P-08,场景编号对照 product_design 场景建模与测试先行步骤
《场景测试用例表》)。

桩接边界(ADR-0040):adapters 取数为桩面,registry 为真值表;
monkeypatch 逐例隔离自动还原。断言预留,预期红,等待工厂实现。
"""

import json

import pytest

from adapters.plan import InternalApiError
from tool import server_plan
from tool.registry import INTERNAL_TOOL_REGISTRY

PLAN_TOOL_KEYS = (
    "plan_query",
    "plan_create",
    "plan_create_entry",
    "plan_collect",
    "plan_rename",
    "plan_remove",
    "plan_delete",
)


def test_p01_registry_contains_plan_tool_keys():
    """P-01 注册表真值表:七个计划工具 key 均已登记。"""
    for key in PLAN_TOOL_KEYS:
        assert key in INTERNAL_TOOL_REGISTRY


@pytest.fixture
def plan_adapter(monkeypatch):
    """计划适配器桩面:按用例注入取数结果或异常。"""
    state = {"calls": [], "result": [], "raised": None}

    async def fake_call(fn_name: str, *args):
        state["calls"].append((fn_name, *args))
        if state["raised"] is not None:
            raise state["raised"]
        return state["result"]

    monkeypatch.setattr(
        server_plan, "list_plans", lambda *a: fake_call("list_plans", *a)
    )
    monkeypatch.setattr(
        server_plan, "get_plan_entries", lambda *a: fake_call("get_plan_entries", *a)
    )
    monkeypatch.setattr(
        server_plan,
        "list_unplanned_entries",
        lambda *a: fake_call("list_unplanned_entries", *a),
    )
    monkeypatch.setattr(
        server_plan, "create_plan", lambda *a: fake_call("create", *a)
    )
    monkeypatch.setattr(
        server_plan, "create_plan_entry", lambda *a: fake_call("create_entry", *a)
    )
    monkeypatch.setattr(
        server_plan, "collect_plan_entry", lambda *a: fake_call("collect", *a)
    )
    monkeypatch.setattr(
        server_plan, "rename_plan", lambda *a: fake_call("rename", *a)
    )
    monkeypatch.setattr(
        server_plan, "remove_plan_entry", lambda *a: fake_call("remove", *a)
    )
    monkeypatch.setattr(
        server_plan, "delete_plan", lambda *a: fake_call("delete", *a)
    )
    monkeypatch.setattr(
        server_plan,
        "request_delete_confirm",
        lambda *a: fake_call("confirm", *a),
    )
    return state


def _invoke(tool):
    return tool._func if hasattr(tool, "_func") else tool


def _last_block(chunk) -> str:
    return chunk.content[-1].text


async def test_p02_query_tool_reads_via_unified_api(plan_adapter):
    """P-02 查询工具:计划清单读经统一接口,回执 JSON(S-10)。"""
    plan_adapter["result"] = [{"id": "plan-1", "name": "三周复习计划"}]
    tool = server_plan.create_plan_query_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(kind="plans")

    assert plan_adapter["calls"][0][0] == "list_plans"
    payload = json.loads(_last_block(chunk))
    assert payload[0]["id"] == "plan-1"


async def test_p02b_query_tool_reads_plan_entries_and_unplanned(plan_adapter):
    """P-02b 查询工具三类读:线性视图按计划 id 读,无计划日程独立读(S-10)。"""
    tool = server_plan.create_plan_query_tool({"cookie": "c-1"})

    plan_adapter["result"] = [{"plan": {"id": "plan-1", "name": "三周复习计划"}, "entries": []}]
    await _invoke(tool)(kind="entries", planId="plan-1")
    plan_adapter["result"] = [{"id": "entry-9", "title": "散落日程"}]
    await _invoke(tool)(kind="unplanned")

    kinds = [call[0] for call in plan_adapter["calls"]]
    assert kinds == ["get_plan_entries", "list_unplanned_entries"]


async def test_p03_create_tool_writes_via_unified_api(plan_adapter):
    """P-03 创建工具:合法名称经统一接口写,回执变更摘要 JSON(S-01)。"""
    plan_adapter["result"] = [{"id": "plan-1", "name": "三周复习计划"}]
    tool = server_plan.create_plan_create_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(name="三周复习计划")

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "created"
    assert payload["planId"] == "plan-1"
    assert chunk.state.value == "running"


async def test_p04_create_entry_tool_attaches_full_fields(plan_adapter):
    """P-04 计划内新建日程工具:完整日期时间字段 + 归属计划,回执 collected(S-02)。"""
    plan_adapter["result"] = [{"id": "entry-1", "planId": "plan-1"}]
    tool = server_plan.create_plan_create_entry_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(
        planId="plan-1",
        date="2026-12-20",
        title="复习",
        startTime="2026-12-20T15:00",
        endTime="2026-12-22T17:00",
    )

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "collected"
    assert payload["planId"] == "plan-1"
    assert payload["entryId"] == "entry-1"


async def test_p05_collect_tool_attaches_existing_entry(plan_adapter):
    """P-05 收纳工具:既有无计划日程收进计划,回执 collected(S-03)。"""
    plan_adapter["result"] = [{"id": "entry-2", "planId": "plan-1"}]
    tool = server_plan.create_plan_collect_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1", entryId="entry-2")

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "collected"
    assert payload["entryId"] == "entry-2"


async def test_p06_rename_tool_reports_updated_action(plan_adapter):
    """P-06 重命名工具:回执 updated 动作与计划 id(S-04)。"""
    plan_adapter["result"] = [{"id": "plan-1", "name": "改名计划"}]
    tool = server_plan.create_plan_rename_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1", name="改名计划")

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "updated"
    assert payload["planId"] == "plan-1"


async def test_p07_remove_tool_reports_removed_action(plan_adapter):
    """P-07 移出工具:日程移出计划回无计划态,回执 removed(S-05)。"""
    plan_adapter["result"] = [{"id": "entry-3", "planId": None}]
    tool = server_plan.create_plan_remove_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1", entryId="entry-3")

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "removed"
    assert payload["entryId"] == "entry-3"


async def test_p08_write_failure_reports_error_without_write(plan_adapter):
    """P-08 写失败:统一接口错误码进入错误块,回执说明原因(S-11/13,AC-5)。"""
    plan_adapter["raised"] = InternalApiError("INVALID_INPUT")
    tool = server_plan.create_plan_create_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(name="三周复习计划")

    assert "INVALID_INPUT" in _last_block(chunk)
    assert chunk.state.value == "error"


async def test_p09_delete_tool_two_phase_without_confirm(plan_adapter):
    """P-09 删除工具发起段:不带确认 → 创建确认请求并回执等待说明,
    不调删除端点(S-06①,BR-5 未经确认不删除)。"""
    plan_adapter["result"] = [{"requestId": "req-1", "planId": "plan-1", "planName": "三周复习计划"}]
    tool = server_plan.create_plan_delete_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1")

    assert plan_adapter["calls"][0][0] == "confirm"
    assert plan_adapter["calls"][-1][0] == "confirm"  # 未出现 delete 调用
    assert "req-1" in _last_block(chunk)


async def test_p10_delete_tool_execute_phase_with_confirm(plan_adapter):
    """P-10 删除工具执行段:带确认请求 id → 调删除端点,回执 deleted(S-07)。"""
    plan_adapter["result"] = [{"id": "plan-1"}]
    tool = server_plan.create_plan_delete_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1", confirmRequestId="req-1")

    assert plan_adapter["calls"][0][0] == "delete"
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "deleted"
    assert payload["planId"] == "plan-1"
