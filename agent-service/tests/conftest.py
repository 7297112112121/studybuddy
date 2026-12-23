"""共享测试夹具（AXY-67）：三域删除工具的状态注入证据状态构造。

按 delete_guard 契约在 AgentState 当前回复消息中写入 AskUser tool_call
（入参=服务端生成的确认题）与 tool_result（state + AskUserMetadata），
供删除工具证据校验读取。
"""

from __future__ import annotations

import json

import pytest
from agentscope.message import Msg, ToolCallBlock, ToolResultBlock
from agentscope.state import AgentState

REPLY_ID = "reply-1"
AGENT_NAME = "studybuddy"


def _build_state(
    *,
    questions: dict,
    selected: list[str],
    other: str | None,
    result_state: str | None,
) -> AgentState:
    call_id = "call-1"
    blocks: list = [
        ToolCallBlock(
            id=call_id,
            name="AskUser",
            input=json.dumps(questions, ensure_ascii=False),
            state="finished",
        )
    ]
    if result_state is not None:
        metadata = {
            "answers": [
                {
                    "question": questions["questions"][0]["question"],
                    "selected": selected,
                    "other": other,
                }
            ]
        }
        blocks.append(
            ToolResultBlock(
                id=call_id,
                name="AskUser",
                output="",
                state=result_state,
                metadata=metadata,
            )
        )
    state = AgentState(session_id="session-1")
    state.reply_id = REPLY_ID
    state.context.append(
        Msg(
            id=REPLY_ID,
            role="assistant",
            name=AGENT_NAME,
            content=blocks,
        )
    )
    return state


@pytest.fixture
def delete_evidence_state():
    """构造含 AskUser 确认证据的 AgentState（默认 confirmed）。"""

    def factory(
        questions: dict,
        *,
        selected: list[str] | None = None,
        other: str | None = None,
        result_state: str | None = "success",
    ) -> AgentState:
        return _build_state(
            questions=questions,
            selected=["确认删除"] if selected is None else selected,
            other=other,
            result_state=result_state,
        )

    return factory