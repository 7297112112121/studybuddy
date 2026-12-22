"""AXY-59 模型调用采集单元测试：快照组装完整/不完整分支与上报失败隔离。"""

from __future__ import annotations

import logging
from datetime import datetime, timezone

import pytest
from agentscope.message import (
    AssistantMsg,
    Msg,
    TextBlock,
    ThinkingBlock,
    ToolCallBlock,
    ToolResultBlock,
)
from agentscope.model import ChatResponse, ChatUsage

from observability.capture import build_model_call_snapshot
from observability.reporter import ModelCallReporter


def _started_at() -> datetime:
    return datetime(2026, 12, 22, 10, 0, 0, tzinfo=timezone.utc)


def _completed_at() -> datetime:
    return datetime(2026, 12, 22, 10, 0, 3, tzinfo=timezone.utc)


def _input_messages() -> list[Msg]:
    system = Msg(
        name="system",
        role="system",
        content=[TextBlock(text="你是学习助手")],
    )
    user = Msg(
        name="user",
        role="user",
        content=[TextBlock(text="什么是导数？")],
    )
    assistant = AssistantMsg(
        name="assistant",
        content=[
            ThinkingBlock(thinking="先回忆定义"),
            ToolCallBlock(id="call-1", name="search", input='{"q":"导数"}'),
        ],
    )
    tool = Msg(
        name="tool",
        role="assistant",
        content=[
            ToolResultBlock(
                id="call-1",
                name="search",
                output="导数是函数的变化率。",
            ),
        ],
    )
    return [system, user, assistant, tool]


def _tool_definitions() -> list[dict]:
    return [
        {
            "type": "function",
            "function": {
                "name": "search",
                "description": "搜索学习资料",
                "parameters": {
                    "type": "object",
                    "properties": {"q": {"type": "string"}},
                },
            },
        }
    ]


def _complete_output() -> ChatResponse:
    return ChatResponse(
        content=[
            ThinkingBlock(thinking="整理回答"),
            TextBlock(text="导数是函数的变化率。"),
            ToolCallBlock(id="call-2", name="calc", input='{"expr":"d/dx x^2"}'),
        ],
        is_last=True,
    )


# S-1: 完整生成式模型调用快照（AC-3 / BR-03）
def test_builds_complete_snapshot_with_all_input_output_categories() -> None:
    snapshot = build_model_call_snapshot(
        call_id="call-1",
        source="chat",
        session_key="session-1",
        user_id="user-1",
        agent_id="agent-1",
        model="deepseek-chat",
        started_at=_started_at(),
        completed_at=_completed_at(),
        messages=_input_messages(),
        tools=_tool_definitions(),
        output=_complete_output(),
        finish_reason="completed",
    )

    assert snapshot == {
        "callId": "call-1",
        "source": "chat",
        "sessionKey": "session-1",
        "userId": "user-1",
        "agentId": "agent-1",
        "model": "deepseek-chat",
        "inputTokens": None,
        "outputTokens": None,
        "startedAt": "2026-12-22T10:00:00Z",
        "completedAt": "2026-12-22T10:00:03Z",
        "status": "complete",
        "missingParts": [],
        "input": {
            "messages": [
                {
                    "role": "system",
                    "blocks": [{"type": "text", "text": "你是学习助手"}],
                },
                {
                    "role": "user",
                    "blocks": [{"type": "text", "text": "什么是导数？"}],
                },
                {
                    "role": "assistant",
                    "blocks": [
                        {"type": "thinking", "text": "先回忆定义"},
                        {
                            "type": "tool_call",
                            "id": "call-1",
                            "name": "search",
                            "input": '{"q":"导数"}',
                        },
                    ],
                },
                {
                    "role": "assistant",
                    "blocks": [
                        {
                            "type": "tool_result",
                            "toolCallId": "call-1",
                            "name": "search",
                            "content": "导数是函数的变化率。",
                        },
                    ],
                },
            ],
            "toolDefinitions": [
                {
                    "name": "search",
                    "description": "搜索学习资料",
                    "parameters": {
                        "type": "object",
                        "properties": {"q": {"type": "string"}},
                    },
                }
            ],
        },
        "output": {
            "blocks": [
                {"type": "thinking", "text": "整理回答"},
                {"type": "text", "text": "导数是函数的变化率。"},
                {
                    "type": "tool_call",
                    "id": "call-2",
                    "name": "calc",
                    "input": '{"expr":"d/dx x^2"}',
                },
            ],
            "finishReason": "completed",
        },
    }


# S-9: 模型响应携带用量时提取输入/输出计数（BR-01 / AC-1）
def test_extracts_input_and_output_usage_from_chat_response() -> None:
    output = ChatResponse(
        content=[TextBlock(text="导数是函数的变化率。")],
        is_last=True,
        usage=ChatUsage(input_tokens=120, output_tokens=80, time=0.4),
    )
    snapshot = build_model_call_snapshot(
        call_id="call-usage-1",
        source="chat",
        session_key="session-usage-1",
        user_id="user-1",
        agent_id="agent-1",
        model="deepseek-chat",
        started_at=_started_at(),
        completed_at=_completed_at(),
        messages=_input_messages(),
        tools=[],
        output=output,
        finish_reason="completed",
    )

    assert snapshot["inputTokens"] == 120
    assert snapshot["outputTokens"] == 80


# S-7: 用量非法值归一为未提供并留痕，不阻断快照其余字段（BR-02 / TR-04）
def test_normalizes_invalid_usage_counts_to_null_and_logs(
    caplog: pytest.LogCaptureFixture,
) -> None:
    output = ChatResponse(
        content=[TextBlock(text="导数是函数的变化率。")],
        is_last=True,
        usage=ChatUsage(input_tokens=-1, output_tokens=2.5, time=0.4),
    )
    with caplog.at_level(logging.WARNING):
        snapshot = build_model_call_snapshot(
            call_id="call-usage-2",
            source="grading",
            session_key="grading-usage-2",
            user_id="user-2",
            agent_id="agent-2",
            model="deepseek-chat",
            started_at=_started_at(),
            completed_at=_completed_at(),
            messages=_input_messages(),
            tools=[],
            output=output,
            finish_reason="completed",
        )

    assert snapshot["inputTokens"] is None
    assert snapshot["outputTokens"] is None
    assert snapshot["status"] == "complete"
    assert any("用量" in record.message for record in caplog.records)


# S-2: 模型调用失败仍保留已有输入并标记不完整（A-4 / BR-03）
def test_marks_incomplete_snapshot_when_model_call_has_no_output() -> None:
    snapshot = build_model_call_snapshot(
        call_id="call-2",
        source="grading",
        session_key="grading-1",
        user_id="user-2",
        agent_id="agent-grading",
        model="deepseek-chat",
        started_at=_started_at(),
        completed_at=None,
        messages=_input_messages(),
        tools=[],
        output=None,
        finish_reason=None,
    )

    assert snapshot["source"] == "grading"
    assert snapshot["status"] == "incomplete"
    assert snapshot["missingParts"] == ["output", "finishReason"]
    assert snapshot["input"] is not None
    assert snapshot["input"]["messages"] is not None
    assert snapshot["output"] == {"blocks": None, "finishReason": None}


# S-3: 工具定义未采集到与实际无工具可区分（BR-03）
def test_distinguishes_missing_tool_definitions_from_empty_tools() -> None:
    snapshot = build_model_call_snapshot(
        call_id="call-3",
        source="memory",
        session_key="memory-1",
        user_id="user-3",
        agent_id=None,
        model="deepseek-chat",
        started_at=_started_at(),
        completed_at=_completed_at(),
        messages=_input_messages(),
        tools=None,
        output=_complete_output(),
        finish_reason="completed",
    )

    assert snapshot["status"] == "incomplete"
    assert snapshot["missingParts"] == ["toolDefinitions"]
    assert snapshot["input"]["toolDefinitions"] is None


# S-4: 上报发送失败不向采集调用方抛错（BR-08）
@pytest.mark.asyncio
async def test_reporter_swallows_send_failure_and_does_not_raise() -> None:
    sent: list[dict] = []

    async def failing_send(snapshot: dict) -> bool:
        sent.append(snapshot)
        raise RuntimeError("next internal endpoint unavailable")

    snapshot = {"callId": "call-4"}
    reporter = ModelCallReporter(failing_send, capacity=4)

    accepted = reporter.submit(snapshot)
    await reporter.drain()

    assert accepted is True
    assert sent == [snapshot]