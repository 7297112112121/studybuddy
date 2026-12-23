"""日历写工具工厂场景单测(创建/修改/删除三工具,C-01~C-05,场景编号对照
product_design 场景建模与测试先行步骤《场景测试用例表》)。

桩接边界(ADR-0029):adapters 取数为桩面,registry 为真值表;
monkeypatch 逐例隔离自动还原。断言预留,预期红,等待工厂实现。
"""

import json

import pytest
from agentscope.state import AgentState

from adapters.calendar import InternalApiError
from tool import server_calendar
from tool.delete_guard import (
    PENDING_INTENT_KEY,
    DeleteTarget,
    build_delete_confirmation_questions,
    build_pending_intent,
)
from tool.registry import INTERNAL_TOOL_REGISTRY

CALENDAR_WRITE_KEYS = ("calendar_create", "calendar_update", "calendar_delete")


def test_c01_registry_contains_calendar_write_keys():
    """C-01 注册表真值表:三个写工具 key 均已登记。"""
    for key in CALENDAR_WRITE_KEYS:
        assert key in INTERNAL_TOOL_REGISTRY


@pytest.fixture
def calendar_adapter(monkeypatch):
    """日历适配器桩面:按用例注入取数结果或异常。"""
    state = {"calls": [], "result": [], "raised": None}

    async def fake_call(fn_name: str, *args):
        state["calls"].append((fn_name, *args))
        if state["raised"] is not None:
            raise state["raised"]
        return state["result"]

    monkeypatch.setattr(
        server_calendar, "create_calendar_entry", lambda *a: fake_call("create", *a)
    )
    monkeypatch.setattr(
        server_calendar, "update_calendar_entry", lambda *a: fake_call("update", *a)
    )
    monkeypatch.setattr(
        server_calendar, "delete_calendar_entry", lambda *a: fake_call("delete", *a)
    )
    monkeypatch.setattr(
        server_calendar, "get_calendar_entry", lambda *a: fake_call("get", *a)
    )
    return state


def _last_block(chunk) -> str:
    return chunk.content[-1].text


async def test_c02_create_tool_writes_via_unified_api(calendar_adapter):
    """C-02 创建工具:完整日期时间载荷经统一接口写,回执变更摘要 JSON(S-01)。"""
    calendar_adapter["result"] = [{"id": "entry-1", "title": "复习"}]
    tool = server_calendar.create_calendar_create_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool

    chunk = await invoke(
        date="2026-12-20",
        title="复习",
        startTime="2026-12-20T15:00",
        endTime="2026-12-22T17:00",
    )

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "created"
    assert payload["entryId"] == "entry-1"
    assert chunk.state.value == "running"
    assert calendar_adapter["calls"][0][1] == {
        "date": "2026-12-20",
        "title": "复习",
        "content": None,
        "startTime": "2026-12-20T15:00",
        "endTime": "2026-12-22T17:00",
    }


async def test_c03_update_tool_reports_updated_action(calendar_adapter):
    """C-03 修改工具:回执 updated 动作与条目 id(S-02)。"""
    calendar_adapter["result"] = [{"id": "entry-2"}]
    tool = server_calendar.create_calendar_update_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool

    chunk = await invoke(
        entryId="entry-2", date="2026-12-16", title="改期复习"
    )

    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "updated"
    assert payload["entryId"] == "entry-2"


async def test_c04_write_failure_reports_error_without_write(calendar_adapter):
    """C-04 写失败:统一接口错误码进入错误块,回执说明原因(S-10,AC-5)。"""
    calendar_adapter["raised"] = InternalApiError("INVALID_INPUT")
    tool = server_calendar.create_calendar_create_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool

    chunk = await invoke(date="2026-12-16", title="复习")

    assert "INVALID_INPUT" in _last_block(chunk)
    assert chunk.state.value == "error"


def _target() -> DeleteTarget:
    return DeleteTarget(target_type="calendar", target_id="e-1", name="周会")


def _pending_state(delete_evidence_state, *, questions, **kwargs):
    state = delete_evidence_state(questions, **kwargs)
    state.middle_context[PENDING_INTENT_KEY] = build_pending_intent(
        state.reply_id, _target(), questions
    )
    return state


async def test_c05_delete_tool_first_call_requires_ask_user_confirmation(
    calendar_adapter, delete_evidence_state
):
    """C-05 删除工具首次调用:取目标规范名称并写待确认意图,回执要求
    逐字调用 AskUser 的确认题,不调删除端点(BR-3 未经确认不删除)。"""
    calendar_adapter["result"] = {"id": "e-1", "title": "周会"}
    tool = server_calendar.create_calendar_delete_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool
    state = AgentState(session_id="session-1")
    state.reply_id = "reply-1"

    chunk = await invoke(entryId="e-1", _agent_state=state)

    kinds = [call[0] for call in calendar_adapter["calls"]]
    assert kinds == ["get"]
    assert "delete" not in kinds
    text = _last_block(chunk)
    assert "AskUser" in text
    assert "周会" in text
    assert "确认删除" in text
    intent = state.middle_context[PENDING_INTENT_KEY]
    assert intent["reply_id"] == "reply-1"
    assert intent["target_id"] == "e-1"
    assert intent["questions"] == build_delete_confirmation_questions(_target())


async def test_c06_delete_tool_executes_only_with_confirmed_evidence(
    calendar_adapter, delete_evidence_state
):
    """C-06 删除工具同回复内 AskUser 选择「确认删除」→ 调删除端点,
    回执 deleted 且清除待确认意图。"""
    calendar_adapter["result"] = {"id": "e-1", "title": "周会"}
    questions = build_delete_confirmation_questions(_target())
    state = _pending_state(delete_evidence_state, questions=questions)
    tool = server_calendar.create_calendar_delete_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool

    chunk = await invoke(entryId="e-1", _agent_state=state)

    kinds = [call[0] for call in calendar_adapter["calls"]]
    assert kinds == ["get", "delete"]
    assert calendar_adapter["calls"][1] == ("delete", "e-1", "c-1")
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "deleted"
    assert payload["entryId"] == "e-1"
    assert PENDING_INTENT_KEY not in state.middle_context


async def test_c07_delete_tool_cancelled_never_deletes(
    calendar_adapter, delete_evidence_state
):
    """C-07 用户选择「取消」→ 零删除并清除待确认意图。"""
    calendar_adapter["result"] = {"id": "e-1", "title": "周会"}
    questions = build_delete_confirmation_questions(_target())
    state = _pending_state(
        delete_evidence_state, questions=questions, selected=["取消"]
    )
    tool = server_calendar.create_calendar_delete_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool

    chunk = await invoke(entryId="e-1", _agent_state=state)

    kinds = [call[0] for call in calendar_adapter["calls"]]
    assert kinds == ["get"]
    assert "取消" in _last_block(chunk)
    assert PENDING_INTENT_KEY not in state.middle_context


async def test_c08_delete_tool_target_missing_reports_error(
    calendar_adapter,
):
    """C-08 目标取数失败 → 错误块携带错误码且零删除。"""
    calendar_adapter["raised"] = InternalApiError("NOT_FOUND")
    tool = server_calendar.create_calendar_delete_tool({"cookie": "c-1"})
    invoke = tool._func if hasattr(tool, "_func") else tool
    state = AgentState(session_id="session-1")

    chunk = await invoke(entryId="e-missing", _agent_state=state)

    assert "NOT_FOUND" in _last_block(chunk)
    assert chunk.state.value == "error"
    assert [call[0] for call in calendar_adapter["calls"]] == ["get"]
