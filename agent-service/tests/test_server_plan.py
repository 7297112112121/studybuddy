"""计划写工具工厂场景单测(七工具:查询/创建/计划内新建/收纳/重命名/移出/
删除,P-01~P-08,场景编号对照 product_design 场景建模与测试先行步骤
《场景测试用例表》)。

桩接边界(ADR-0029):adapters 取数为桩面,registry 为真值表;
monkeypatch 逐例隔离自动还原。断言预留,预期红,等待工厂实现。
"""

import json

import pytest
from agentscope.state import AgentState

from adapters.plan import InternalApiError
from tool.delete_guard import (
    PENDING_INTENT_KEY,
    DeleteTarget,
    build_delete_confirmation_questions,
    build_pending_intent,
)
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
        server_plan, "get_plan", lambda *a: fake_call("get", *a)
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


def _delete_target() -> DeleteTarget:
    return DeleteTarget(target_type="plan", target_id="plan-1", name="三周复习计划")


def _pending_state(delete_evidence_state, *, questions, **kwargs):
    state = delete_evidence_state(questions, **kwargs)
    state.middle_context[PENDING_INTENT_KEY] = build_pending_intent(
        state.reply_id, _delete_target(), questions
    )
    return state


async def test_p09_delete_tool_first_call_requires_ask_user_confirmation(
    plan_adapter,
):
    """P-09 删除工具首次调用:取目标规范名称并写待确认意图,回执要求
    逐字调用 AskUser 的确认题,不调删除端点(BR-5 未经确认不删除)。"""
    plan_adapter["result"] = {"id": "plan-1", "name": "三周复习计划"}
    tool = server_plan.create_plan_delete_tool({"cookie": "c-1"})
    state = AgentState(session_id="session-1")
    state.reply_id = "reply-1"

    chunk = await _invoke(tool)(planId="plan-1", _agent_state=state)

    kinds = [call[0] for call in plan_adapter["calls"]]
    assert kinds == ["get"]
    assert "delete" not in kinds
    text = _last_block(chunk)
    assert "AskUser" in text
    assert "三周复习计划" in text
    assert "确认删除" in text
    intent = state.middle_context[PENDING_INTENT_KEY]
    assert intent["reply_id"] == "reply-1"
    assert intent["target_id"] == "plan-1"
    assert intent["questions"] == build_delete_confirmation_questions(
        _delete_target()
    )


async def test_p10_delete_tool_executes_only_with_confirmed_evidence(
    plan_adapter, delete_evidence_state
):
    """P-10 删除工具同回复内 AskUser 选择「确认删除」→ 调删除端点,
    回执 deleted 且清除待确认意图。"""
    plan_adapter["result"] = {"id": "plan-1", "name": "三周复习计划"}
    questions = build_delete_confirmation_questions(_delete_target())
    state = _pending_state(delete_evidence_state, questions=questions)
    tool = server_plan.create_plan_delete_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1", _agent_state=state)

    kinds = [call[0] for call in plan_adapter["calls"]]
    assert kinds == ["get", "delete"]
    assert plan_adapter["calls"][1] == ("delete", "plan-1", "c-1")
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "deleted"
    assert payload["planId"] == "plan-1"
    assert PENDING_INTENT_KEY not in state.middle_context


async def test_p11_delete_tool_missing_result_never_deletes(
    plan_adapter, delete_evidence_state
):
    """P-11 无 AskUser tool_result(未作答/仅文本) → 零删除。"""
    plan_adapter["result"] = {"id": "plan-1", "name": "三周复习计划"}
    questions = build_delete_confirmation_questions(_delete_target())
    state = _pending_state(
        delete_evidence_state, questions=questions, result_state=None
    )
    tool = server_plan.create_plan_delete_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(planId="plan-1", _agent_state=state)

    kinds = [call[0] for call in plan_adapter["calls"]]
    assert kinds == ["get"]
    assert "未执行任何删除操作" in _last_block(chunk)
    assert PENDING_INTENT_KEY not in state.middle_context
