"""日历事件桥中间件场景单测(AXY-35 实现期小修正,开发者裁定中间件桥接
形:工具写事件载荷入 ToolChunk.metadata,中间件 on_acting 读并发)。

桩接边界(ADR-0029):发布组合的桩面为桩 bus 的 log_append/publish 两
公共方法(而非框架私有 publish_session_event——开发者裁定弃用私有路径,
本组合为全公共面等价实现),既钉住 metadata→事件映射,也钉住组合语义
(会话事件流键/replay 限长/_entry_id 扇出);next_handler 产出为真值;
逐例隔离自动还原。事件名与值形以 Next 侧 src/share/ai/calendar-events.ts
契约为真值表,逐字对齐断言先行。
"""

import pytest
from agentscope.app.message_bus import MessageBusKeys
from agentscope.message import TextBlock
from agentscope.tool import ToolChunk

from events.calendar import (
    CALENDAR_CHANGED_EVENT,
    CALENDAR_DELETE_CONFIRM_EVENT,
    CalendarEventBridgeMiddleware,
)

# 与 Next 侧契约逐字对齐(硬约束,改动须两侧同步)
NEXT_CONTRACT_EVENT_NAMES = (
    "calendar_changed",
    "calendar_delete_confirm_requested",
)

SESSION_ID = "session-1"


class _RecordingBus:
    """公共面桩 bus:记录 log_append/publish 调用,entry id 按序生成。"""

    def __init__(self) -> None:
        self.appends: list[tuple[str, dict, int]] = []
        self.publishes: list[tuple[str, dict]] = []

    async def log_append(self, key: str, event: dict, max_len: int) -> str:
        self.appends.append((key, dict(event), max_len))
        return f"entry-{len(self.appends)}"

    async def publish(self, key: str, payload: dict) -> None:
        self.publishes.append((key, dict(payload)))


def test_b01_event_names_match_next_contract():
    """B-01 契约对齐:python 侧事件名常量与 Next 侧逐字一致。"""
    assert CALENDAR_CHANGED_EVENT == NEXT_CONTRACT_EVENT_NAMES[0]
    assert CALENDAR_DELETE_CONFIRM_EVENT == NEXT_CONTRACT_EVENT_NAMES[1]


@pytest.fixture
def published():
    """桩 bus 装配:同一实例注入中间件,调用记录即发布记录。"""
    return {"bus": _RecordingBus()}


def _chunk(metadata) -> ToolChunk:
    """构造带指定 metadata 的工具产出块。"""
    return ToolChunk(content=[TextBlock(text="ok")], metadata=metadata)


def _next_handler(items):
    """内层产出桩:原样依次 yield 传入条目。"""

    async def handler(**_kwargs):
        for item in items:
            yield item

    return handler


async def _run_bridge(items, bus):
    """装配桥中间件(注入桩 bus)并执行 on_acting,返回透传产出列表。"""
    middleware = CalendarEventBridgeMiddleware(bus, SESSION_ID)
    tool_call = type("ToolCallStub", (), {"name": "calendar_create"})()
    out = []
    async for item in middleware.on_acting(
        agent=None,
        input_kwargs={"tool_call": tool_call},
        next_handler=_next_handler(items),
    ):
        out.append(item)
    return out


async def test_b02_changed_metadata_published(published):
    """B-02 变更事件:metadata 含 calendar_changed 键 → 以契约 name/value
    经会话事件流键发出(replay 限长 + _entry_id 扇出),产出原样透传。"""
    chunk = _chunk({CALENDAR_CHANGED_EVENT: {"action": "created", "entryId": "e-1"}})
    bus = published["bus"]

    out = await _run_bridge([chunk], bus)

    assert out == [chunk]  # 透传不变形
    assert len(bus.appends) == 1
    key, event, max_len = bus.appends[0]
    assert key == MessageBusKeys.session_events(SESSION_ID)  # 会话事件流键
    assert max_len == MessageBusKeys.SESSION_REPLAY_MAX_LEN
    assert event["name"] == "calendar_changed"
    assert event["value"] == {"action": "created", "entryId": "e-1"}
    assert len(bus.publishes) == 1
    fan_key, fan_payload = bus.publishes[0]
    assert fan_key == key  # 同键实时扇出
    assert fan_payload["_entry_id"] == "entry-1"
    assert fan_payload["name"] == "calendar_changed"


async def test_b03_delete_confirm_metadata_published(published):
    """B-03 确认事件:metadata 含 calendar_delete_confirm_requested 键 →
    以契约 name/value(requestId/entryId/title)发出。"""
    value = {"requestId": "req-1", "entryId": "e-1", "title": "周会"}
    chunk = _chunk({CALENDAR_DELETE_CONFIRM_EVENT: value})
    bus = published["bus"]

    await _run_bridge([chunk], bus)

    assert len(bus.appends) == 1
    event = bus.appends[0][1]
    assert event["name"] == "calendar_delete_confirm_requested"
    assert event["value"] == value


async def test_b04_empty_metadata_zero_publish(published):
    """B-04 零发布:产出无 metadata 或无日历事件键 → 不发事件,透传不变形。"""
    empty = _chunk({})
    foreign = _chunk({"mcp_progress": {"reply_id": "r-1"}})
    bus = published["bus"]

    out = await _run_bridge([empty, foreign], bus)

    assert out == [empty, foreign]
    assert bus.appends == []
    assert bus.publishes == []


async def test_b05_non_toolchunk_items_passthrough(published):
    """B-05 非 ToolChunk 产出(如中间对象)原样透传且零发布。"""
    plain = {"unexpected": "item"}
    bus = published["bus"]

    out = await _run_bridge([plain, _chunk({})], bus)

    assert out[0] is plain
    assert bus.appends == []
    assert bus.publishes == []
