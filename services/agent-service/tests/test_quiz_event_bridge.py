"""题库事件桥中间件场景单测(形同构 test_calendar_event_bridge.py)。

桩接边界(ADR-0029):发布组合的桩面为桩 bus 的 log_append/publish 两
公共方法,既钉住「开始事件取工具入参、回执事件取 metadata」的映射,
也钉住组合语义;next_handler 产出为真值;逐例隔离自动还原。事件名与
值形以 Next 侧 src/share/ai/bank-events.ts 契约为真值表,逐字对齐。
"""

import pytest
from agentscope.message import TextBlock
from agentscope.tool import ToolChunk

from events.quiz import (
    QUIZ_CHANGED_EVENT,
    QUIZ_FAILED_EVENT,
    QUIZ_GENERATE_TOOL_NAME,
    QuizEventBridgeMiddleware,
)

# 与 Next 侧契约逐字对齐(硬约束,改动须两侧同步)
NEXT_CONTRACT_EVENT_NAMES = ("quiz_started", "quiz_changed", "quiz_failed")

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
    from events.quiz import QUIZ_STARTED_EVENT

    assert QUIZ_STARTED_EVENT == NEXT_CONTRACT_EVENT_NAMES[0]
    assert QUIZ_CHANGED_EVENT == NEXT_CONTRACT_EVENT_NAMES[1]
    assert QUIZ_FAILED_EVENT == NEXT_CONTRACT_EVENT_NAMES[2]


@pytest.fixture
def bus():
    return _RecordingBus()


def _chunk(metadata: dict | None = None) -> ToolChunk:
    return ToolChunk(content=[TextBlock(text="ok")], metadata=metadata or {})


def _next_handler(items):
    async def handler(**_kwargs):
        for item in items:
            yield item

    return handler


def _quiz_tool_call(arguments: dict):
    """quiz_generate 工具调用桩:name + 入参映射(开始事件载荷来源)。"""
    return type(
        "ToolCallStub",
        (),
        {"name": QUIZ_GENERATE_TOOL_NAME, "arguments": arguments},
    )()


def _published_names(recording_bus: _RecordingBus) -> list[str]:
    return [payload["name"] for _key, payload in recording_bus.publishes]


async def _run_bridge(items, recording_bus, tool_call=None):
    middleware = QuizEventBridgeMiddleware(recording_bus, SESSION_ID)
    input_kwargs = (
        {"tool_call": tool_call} if tool_call is not None else {}
    )
    out = []
    async for item in middleware.on_acting(
        agent=None, input_kwargs=input_kwargs, next_handler=_next_handler(items)
    ):
        out.append(item)
    return out


async def test_b02_started_event_published_on_tool_start(bus):
    """B-02 开始事件:quiz_generate 执行开始即发布 quiz_started,载荷取
    工具入参的科目/章节;产出原样透传。"""
    tool_call = _quiz_tool_call(
        {"subject": "计算机网络", "chapter": "第三章"}
    )
    chunk = _chunk()

    out = await _run_bridge([chunk], bus, tool_call=tool_call)

    assert out == [chunk]
    started = [
        payload for _key, payload in bus.publishes
        if payload["name"] == "quiz_started"
    ]
    assert len(started) == 1
    assert started[0]["value"] == {
        "subject": "计算机网络",
        "chapter": "第三章",
    }
    assert len(bus.appends) == 1


async def test_b03_changed_and_failed_events_from_metadata(bus):
    """B-03 回执事件:ToolChunk.metadata 携 quiz 事件键时逐个发布。"""
    changed = _chunk(
        {QUIZ_CHANGED_EVENT: {"subject": "计算机网络", "chapter": "第三章", "count": 3}}
    )
    failed = _chunk({QUIZ_FAILED_EVENT: {"reason": "INVALID_INPUT"}})

    await _run_bridge([changed, failed], bus)

    names = _published_names(bus)
    assert "quiz_changed" in names
    assert "quiz_failed" in names


async def test_b04_no_quiz_metadata_zero_publish(bus):
    """B-04 零发布:无 quiz 事件键的产出不发布任何事件。"""
    chunk = _chunk()

    out = await _run_bridge([chunk], bus)

    assert out == [chunk]
    assert bus.publishes == []
