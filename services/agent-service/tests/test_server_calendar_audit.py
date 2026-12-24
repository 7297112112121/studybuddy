"""AI 日程写工具审计留痕测试（EV-01/02/03）：pino JSON 行留痕（ADR-0035）
在 python 侧对应 logging 留痕——成功写必须记录条目 ID、归属账号（user_id）
与会话标识（session_id）；EV-04/05 不留痕（留痕在对话记录中天然存在）。
适配器桩接，闭包直调（对齐 test_server_calendar_write 桩形）。
"""

import logging

import pytest
from agentscope.state import AgentState

from adapters.next_client import InternalApiError
from tool.delete_guard import (
    PENDING_INTENT_KEY,
    DeleteTarget,
    build_delete_confirmation_questions,
    build_pending_intent,
)
from tool.server_calendar import (
    create_calendar_create_tool,
    create_calendar_delete_tool,
    create_calendar_update_tool,
)

CREDENTIAL = {"cookie": "sid=1", "user_id": "user-1", "session_id": "sess-9"}


def closure_of(tool):
    return tool._func if hasattr(tool, "_func") else tool


def audit_records(caplog, marker: str):
    return [r for r in caplog.records if marker in r.getMessage()]


@pytest.mark.asyncio
class TestAuditTrail:
    async def test_ev01_create_success_logs_entry_user_session(self, caplog):
        """EV-01:创建成功留痕含条目 ID、归属账号与会话标识。"""
        import tool.server_calendar as server_calendar

        async def fake_create(payload, cookie):
            return [{"id": "entry-1", "title": "周会"}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_calendar, "create_calendar_entry", fake_create)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_calendar"):
                await closure_of(create_calendar_create_tool(CREDENTIAL))(
                    date="2026-12-09", title="周会"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日历条目已创建")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "entryId=entry-1" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev02_update_success_logs_entry_user_session(self, caplog):
        """EV-02:修改成功留痕含条目 ID、归属账号与会话标识。"""
        import tool.server_calendar as server_calendar

        async def fake_update(entry_id, payload, cookie):
            return [{"id": entry_id}]

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_calendar, "update_calendar_entry", fake_update)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_calendar"):
                await closure_of(create_calendar_update_tool(CREDENTIAL))(
                    entryId="entry-2",
                    date="2026-12-09",
                    title="周会改",
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日历条目已更新")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "entryId=entry-2" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev03_delete_confirmed_logs_entry_user_session(
        self, caplog, delete_evidence_state
    ):
        """EV-03:确认后删除成功留痕含条目 ID、归属账号与会话标识。"""
        import tool.server_calendar as server_calendar

        target = DeleteTarget("calendar", "entry-3", "周会")
        questions = build_delete_confirmation_questions(target)
        state = delete_evidence_state(questions)
        state.middle_context[PENDING_INTENT_KEY] = build_pending_intent(
            state.reply_id, target, questions
        )

        async def fake_get(entry_id, cookie):
            return {"id": entry_id, "title": "周会"}

        async def fake_delete(entry_id, cookie):
            return None

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_calendar, "get_calendar_entry", fake_get)
        monkey.setattr(server_calendar, "delete_calendar_entry", fake_delete)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_calendar"):
                await closure_of(create_calendar_delete_tool(CREDENTIAL))(
                    entryId="entry-3", _agent_state=state
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日历条目已删除")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "entryId=entry-3" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev04_05_no_delete_audit_on_confirm_round(self, caplog):
        """EV-04/05:确认发起回执不留成功写痕,仅写结构化拒绝审计
        (confirmation_required),不调用删除端点。"""
        import tool.server_calendar as server_calendar

        async def fake_get(entry_id, cookie):
            return {"id": entry_id, "title": "周会"}

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_calendar, "get_calendar_entry", fake_get)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_calendar"):
                await closure_of(create_calendar_delete_tool(CREDENTIAL))(
                    entryId="entry-4",
                    _agent_state=AgentState(session_id="sess-4"),
                )
        finally:
            monkey.undo()

        assert audit_records(caplog, "日历条目已删除") == []
        guard_records = audit_records(caplog, "delete_guard_audit")
        assert len(guard_records) == 1
        assert guard_records[0].reason == "confirmation_required"
        assert guard_records[0].result == "rejected"

    async def test_failure_path_logs_error_with_entry_user(self, caplog):
        """失败臂留痕:错误日志含条目 ID 与归属账号(错误码入载荷)。"""
        import tool.server_calendar as server_calendar

        async def fake_update(entry_id, payload, cookie):
            raise InternalApiError("INVALID_INPUT")

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_calendar, "update_calendar_entry", fake_update)
        try:
            with caplog.at_level(logging.ERROR, logger="tool.server_calendar"):
                await closure_of(create_calendar_update_tool(CREDENTIAL))(
                    entryId="entry-5",
                    date="2026-12-09",
                    title="周会",
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日历修改失败")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "entryId=entry-5" in message
        assert "user_id=user-1" in message
