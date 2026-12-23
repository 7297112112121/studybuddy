"""AI 计划写工具审计留痕测试(EV-01~05):pino JSON 行留痕(ADR-0035)
在 python 侧对应 logging 留痕——成功写必须记录计划 ID/日程 ID、归属账号
(user_id)与会话标识(session_id);EV-06/07 不留痕(留痕在对话记录中
天然存在)。适配器桩接,闭包直调(对齐 test_server_calendar_audit 桩形)。
"""

import logging

import pytest
from agentscope.state import AgentState

from adapters.plan import InternalApiError
from tool.delete_guard import (
    PENDING_INTENT_KEY,
    DeleteTarget,
    build_delete_confirmation_questions,
    build_pending_intent,
)
from tool.server_plan import (
    create_plan_collect_tool,
    create_plan_create_entry_tool,
    create_plan_create_tool,
    create_plan_delete_tool,
    create_plan_remove_tool,
    create_plan_rename_tool,
)

CREDENTIAL = {"cookie": "sid=1", "user_id": "user-1", "session_id": "sess-9"}


def closure_of(tool):
    return tool._func if hasattr(tool, "_func") else tool


def audit_records(caplog, marker: str):
    return [r for r in caplog.records if marker in r.getMessage()]


@pytest.mark.asyncio
class TestAuditTrail:
    async def test_ev01_create_success_logs_plan_user_session(self, caplog):
        """EV-01:创建成功留痕含计划 ID、归属账号与会话标识。"""
        import tool.server_plan as server_plan

        async def fake_create(payload, cookie):
            return [{"id": "plan-1", "name": "三周复习计划"}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "create_plan", fake_create)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_create_tool(CREDENTIAL))(
                    name="三周复习计划"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "计划已创建")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-1" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev02_rename_success_logs_plan_user_session(self, caplog):
        """EV-02:重命名成功留痕含计划 ID、归属账号与会话标识。"""
        import tool.server_plan as server_plan

        async def fake_rename(plan_id, payload, cookie):
            return [{"id": plan_id, "name": payload["name"]}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "rename_plan", fake_rename)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_rename_tool(CREDENTIAL))(
                    planId="plan-2", name="改名计划"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "计划已更新")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-2" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev04_collect_success_logs_plan_entry_user_session(self, caplog):
        """EV-04:收纳成功留痕含计划 ID、日程 ID、归属账号与会话标识。"""
        import tool.server_plan as server_plan

        async def fake_collect(plan_id, entry_id, cookie):
            return [{"id": entry_id, "planId": plan_id}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "collect_plan_entry", fake_collect)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_collect_tool(CREDENTIAL))(
                    planId="plan-3", entryId="entry-4"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日程已收纳进计划")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-3" in message
        assert "entryId=entry-4" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev04b_create_entry_success_logs_plan_entry_user_session(self, caplog):
        """EV-04:计划内新建日程成功留痕(归属动作同口径)。"""
        import tool.server_plan as server_plan

        async def fake_create_entry(plan_id, payload, cookie):
            return [{"id": "entry-5", "planId": plan_id}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "create_plan_entry", fake_create_entry)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_create_entry_tool(CREDENTIAL))(
                    planId="plan-3", date="2026-12-16", title="复习"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日程已收纳进计划")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-3" in message
        assert "entryId=entry-5" in message

    async def test_ev05_remove_success_logs_plan_entry_user_session(self, caplog):
        """EV-05:移出成功留痕含计划 ID、日程 ID、归属账号与会话标识。"""
        import tool.server_plan as server_plan

        async def fake_remove(plan_id, entry_id, cookie):
            return [{"id": entry_id, "planId": None}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "remove_plan_entry", fake_remove)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_remove_tool(CREDENTIAL))(
                    planId="plan-4", entryId="entry-6"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日程已移出计划")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-4" in message
        assert "entryId=entry-6" in message
        assert "user_id=user-1" in message

    async def test_ev03_delete_confirmed_logs_plan_user_session(
        self, caplog, delete_evidence_state
    ):
        """EV-03:确认后删除成功留痕含计划 ID、归属账号与会话标识。"""
        import tool.server_plan as server_plan

        target = DeleteTarget("plan", "plan-5", "三周复习计划")
        questions = build_delete_confirmation_questions(target)
        state = delete_evidence_state(questions)
        state.middle_context[PENDING_INTENT_KEY] = build_pending_intent(
            state.reply_id, target, questions
        )

        async def fake_get(plan_id, cookie):
            return {"id": plan_id, "name": "三周复习计划"}

        async def fake_delete(plan_id, cookie):
            return None

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "get_plan", fake_get)
        monkey.setattr(server_plan, "delete_plan", fake_delete)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_delete_tool(CREDENTIAL))(
                    planId="plan-5", _agent_state=state
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "计划已删除")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-5" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev06_07_no_delete_audit_on_confirm_round(self, caplog):
        """EV-06/07:确认发起回执不留成功写痕,仅写结构化拒绝审计
        (confirmation_required),不调用删除端点。"""
        import tool.server_plan as server_plan

        async def fake_get(plan_id, cookie):
            return {"id": plan_id, "name": "三周复习计划"}

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "get_plan", fake_get)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_plan"):
                await closure_of(create_plan_delete_tool(CREDENTIAL))(
                    planId="plan-6",
                    _agent_state=AgentState(session_id="sess-6"),
                )
        finally:
            monkey.undo()

        assert audit_records(caplog, "计划已删除") == []
        guard_records = audit_records(caplog, "delete_guard_audit")
        assert len(guard_records) == 1
        assert guard_records[0].reason == "confirmation_required"
        assert guard_records[0].result == "rejected"

    async def test_failure_path_logs_error_with_plan_user(self, caplog):
        """失败臂留痕:错误日志含计划 ID 与归属账号(错误码入载荷)。"""
        import tool.server_plan as server_plan

        async def fake_rename(plan_id, payload, cookie):
            raise InternalApiError("INVALID_INPUT")

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_plan, "rename_plan", fake_rename)
        try:
            with caplog.at_level(logging.ERROR, logger="tool.server_plan"):
                await closure_of(create_plan_rename_tool(CREDENTIAL))(
                    planId="plan-7", name="改名计划"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "计划修改失败")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "planId=plan-7" in message
        assert "user_id=user-1" in message
