"""AI 日程写工具审计留痕测试（EV-01/02/03）：pino JSON 行留痕（ADR-0035）
在 python 侧对应 logging 留痕——成功写必须记录条目 ID、归属账号（user_id）
与会话标识（session_id）；EV-04/05 不留痕（留痕在对话记录中天然存在）。
适配器桩接，闭包直调（对齐 test_server_calendar_write 桩形）。
"""

import logging

import pytest

from adapters.next_client import InternalApiError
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

    async def test_ev03_delete_confirmed_logs_entry_user_session(self, caplog):
        """EV-03:确认后删除成功留痕含条目 ID、归属账号与会话标识。"""
        import tool.server_calendar as server_calendar

        async def fake_delete(entry_id, confirm_request_id, cookie):
            return {"deleted": True}

        monkey = pytest.MonkeyPatch()
        monkey.setattr(server_calendar, "delete_calendar_entry", fake_delete)
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_calendar"):
                await closure_of(create_calendar_delete_tool(CREDENTIAL))(
                    entryId="entry-3", confirmRequestId="req-3"
                )
        finally:
            monkey.undo()

        records = audit_records(caplog, "日历条目已删除")
        assert len(records) == 1
        message = records[0].getMessage()
        assert "entryId=entry-3" in message
        assert "user_id=user-1" in message
        assert "session_id=sess-9" in message

    async def test_ev04_05_no_audit_for_confirm_round_and_receipt(self, caplog):
        """EV-04/05:发起段确认回执与执行段回执均不留成功写痕(留痕在
        对话记录),发起段仅记确认请求创建事实。"""
        import tool.server_calendar as server_calendar

        async def fake_request_delete_confirm(entry_id, user_id):
            return {"requestId": "req-4", "entryId": entry_id, "title": "周会"}

        monkey = pytest.MonkeyPatch()
        monkey.setattr(
            server_calendar, "request_delete_confirm", fake_request_delete_confirm
        )
        try:
            with caplog.at_level(logging.INFO, logger="tool.server_calendar"):
                await closure_of(create_calendar_delete_tool(CREDENTIAL))(
                    entryId="entry-4"
                )
        finally:
            monkey.undo()

        assert audit_records(caplog, "日历条目已删除") == []
        assert len(audit_records(caplog, "删除确认请求已创建")) == 1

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
