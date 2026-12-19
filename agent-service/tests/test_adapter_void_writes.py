"""无载荷写适配器单测(FIX-4):Next 侧返回 void 的写端点响应无 data 键,
适配器经 ensure_ok 仅校验 {ok} 成功臂/失败臂,不得抛 KeyError。
"""

import pytest

from adapters import calendar, classroom, plan
from adapters.next_client import InternalApiError

VOID_WRITE_CASES = [
    pytest.param(
        calendar,
        "put_json",
        lambda: calendar.update_calendar_entry(
            "entry-1",
            {"date": "2026-12-21", "title": "复习"},
            "cookie-1",
        ),
        id="calendar-update",
    ),
    pytest.param(
        calendar,
        "delete_json",
        lambda: calendar.delete_calendar_entry("entry-1", "req-1", "cookie-1"),
        id="calendar-delete",
    ),
    pytest.param(
        plan,
        "post_json",
        lambda: plan.collect_plan_entry("plan-1", "entry-1", "cookie-1"),
        id="plan-collect",
    ),
    pytest.param(
        plan,
        "put_json",
        lambda: plan.rename_plan("plan-1", {"name": "新计划"}, "cookie-1"),
        id="plan-rename",
    ),
    pytest.param(
        plan,
        "delete_json",
        lambda: plan.remove_plan_entry("plan-1", "entry-1", "cookie-1"),
        id="plan-remove-entry",
    ),
    pytest.param(
        plan,
        "delete_json",
        lambda: plan.delete_plan("plan-1", "req-1", "cookie-1"),
        id="plan-delete",
    ),
    pytest.param(
        classroom,
        "put_json",
        lambda: classroom.save_classroom_code(
            "code-1",
            {"content": "print(1)", "language": "python"},
            "cookie-1",
        ),
        id="classroom-save",
    ),
]


@pytest.fixture
def wire_stub(monkeypatch):
    """wire 通用形桩面:注入响应载荷并统计调用次数。"""
    state = {"payload": {"ok": True}, "calls": 0}

    def install(module, attr):
        async def fake(*_args, **_kwargs):
            state["calls"] += 1
            return state["payload"]

        monkeypatch.setattr(module, attr, fake)
        return state

    return install


@pytest.mark.parametrize(("module", "wire_attr", "call"), VOID_WRITE_CASES)
async def test_void_write_accepts_ok_true_without_data(
    wire_stub, module, wire_attr, call
):
    """写端点返回 {ok:true}(无 data 键) → 适配器成功返回 None 且发过写请求。"""
    state = wire_stub(module, wire_attr)

    result = await call()

    assert result is None
    assert state["calls"] == 1


@pytest.mark.parametrize(("module", "wire_attr", "call"), VOID_WRITE_CASES)
async def test_void_write_raises_internal_api_error_on_failure_arm(
    wire_stub, module, wire_attr, call
):
    """写端点返回失败臂 → 适配器原样抛 InternalApiError 携带错误码。"""
    state = wire_stub(module, wire_attr)
    state["payload"] = {"ok": False, "error": "INVALID_INPUT"}

    with pytest.raises(InternalApiError) as exc_info:
        await call()

    assert exc_info.value.code == "INVALID_INPUT"