"""删除确认证据校验红靶(AXY-67,D-08;场景 S12-S20)。

覆盖:确认题生成(写明名称+确认删除/取消)、证据矩阵(无证据/取消/其他/
伪造文本/参数不一致/跨目标/已消费/中断)、审计日志不含敏感正文。
实现前预期红(NotImplementedError/断言失败)。
"""

from __future__ import annotations

import json
import logging

import pytest
from agentscope.message import Msg, ToolCallBlock, ToolResultBlock
from agentscope.state import AgentState

from tool.delete_guard import (
    DELETE_CANCEL_LABEL,
    DELETE_CONFIRM_LABEL,
    DeleteTarget,
    PENDING_INTENT_KEY,
    build_delete_confirmation_questions,
    build_pending_intent,
    check_delete_evidence,
    record_delete_audit,
)

AGENT_NAME = "studybuddy"
REPLY_ID = "reply-1"
SESSION_ID = "session-1"
USER_ID = "user-1"
TARGET = DeleteTarget(
    target_type="calendar", target_id="entry-1", name="周会"
)


def _expected_questions() -> dict:
    return build_delete_confirmation_questions(TARGET)


def _state_with(
    *,
    tool_call_input: str,
    result_state: str | None = "success",
    metadata: dict | None = None,
) -> AgentState:
    call_id = "call-1"
    blocks: list = [
        ToolCallBlock(
            id=call_id,
            name="AskUser",
            input=tool_call_input,
            state="finished",
        )
    ]
    if result_state is not None:
        blocks.append(
            ToolResultBlock(
                id=call_id,
                name="AskUser",
                output="",
                state=result_state,
                metadata=metadata,
            )
        )
    state = AgentState(session_id=SESSION_ID)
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


def _eval(state: AgentState, target: DeleteTarget = TARGET):
    return check_delete_evidence(
        state=state,
        agent_name=AGENT_NAME,
        reply_id=REPLY_ID,
        target=target,
        expected_questions=_expected_questions(),
    )


def test_s12_questions_name_target_and_fixed_labels():
    """S12:确认题写明对象名称,选项固定确认删除/取消,单选且无其他标签。"""
    params = _expected_questions()
    assert len(params["questions"]) == 1
    question = params["questions"][0]
    assert "周会" in question["question"]
    labels = [option["label"] for option in question["options"]]
    assert labels == [DELETE_CONFIRM_LABEL, DELETE_CANCEL_LABEL]
    assert question["multi_select"] is False
    assert "entry-1" in (question.get("context") or "")
    assert "周会" in (question.get("context") or "")


def test_pending_intent_binds_reply_and_target():
    intent = build_pending_intent(REPLY_ID, TARGET, _expected_questions())
    assert intent["reply_id"] == REPLY_ID
    assert intent["target_type"] == "calendar"
    assert intent["target_id"] == "entry-1"
    assert intent["questions"] == _expected_questions()
    assert PENDING_INTENT_KEY


def test_s13_confirmed_answer_yields_confirmed():
    questions = _expected_questions()
    meta = {
        "answers": [
            {
                "question": questions["questions"][0]["question"],
                "selected": [DELETE_CONFIRM_LABEL],
                "other": None,
            }
        ]
    }
    state = _state_with(
        tool_call_input=json.dumps(questions, ensure_ascii=False),
        metadata=meta,
    )
    evidence = _eval(state)
    assert evidence.decision == "confirmed"
    assert evidence.tool_call_id == "call-1"


@pytest.mark.parametrize(
    ("selected", "other", "decision"),
    [
        ([DELETE_CANCEL_LABEL], None, "cancelled"),
        ([], "换个时间再说", "other"),
        ([DELETE_CONFIRM_LABEL], "顺便删别的", "invalid"),
        ([], None, "invalid"),
    ],
)
def test_s14_non_confirm_answers_never_confirm(selected, other, decision):
    questions = _expected_questions()
    meta = {
        "answers": [
            {
                "question": questions["questions"][0]["question"],
                "selected": selected,
                "other": other,
            }
        ]
    }
    state = _state_with(
        tool_call_input=json.dumps(questions, ensure_ascii=False),
        metadata=meta,
    )
    assert _eval(state).decision == decision


def test_s15_missing_tool_result_is_not_confirmed():
    """S15:模型伪造普通文本/未作答(无 tool_result)不得作为证据。"""
    state = _state_with(
        tool_call_input=json.dumps(_expected_questions(), ensure_ascii=False),
        result_state=None,
    )
    assert _eval(state).decision == "missing"


def test_s16_question_text_must_match_verbatim():
    """S16:模型改写题干/选项后提交,参数不一致不构成证据。"""
    questions = _expected_questions()
    tampered = {
        "questions": [
            {**questions["questions"][0], "question": "确定删除「周会」吗?"}
        ]
    }
    state = _state_with(
        tool_call_input=json.dumps(tampered, ensure_ascii=False),
        metadata={
            "answers": [
                {
                    "question": "确定删除「周会」吗?",
                    "selected": [DELETE_CONFIRM_LABEL],
                    "other": None,
                }
            ]
        },
    )
    assert _eval(state).decision != "confirmed"


def test_s17_cross_target_change_invalidates_confirmation():
    """S17:目标名称/标识变化后旧确认不得用于新目标。"""
    questions = _expected_questions()
    other_target = DeleteTarget(
        target_type="calendar", target_id="entry-2", name="评审会"
    )
    state = _state_with(
        tool_call_input=json.dumps(questions, ensure_ascii=False),
        metadata={
            "answers": [
                {
                    "question": questions["questions"][0]["question"],
                    "selected": [DELETE_CONFIRM_LABEL],
                    "other": None,
                }
            ]
        },
    )
    assert _eval(state, target=other_target).decision != "confirmed"


def test_s18_interrupted_result_is_not_confirmed():
    """S18:被中断(interrupted)的 tool_result 不可复用为确认。"""
    questions = _expected_questions()
    state = _state_with(
        tool_call_input=json.dumps(questions, ensure_ascii=False),
        result_state="interrupted",
        metadata={
            "answers": [
                {
                    "question": questions["questions"][0]["question"],
                    "selected": [DELETE_CONFIRM_LABEL],
                    "other": None,
                }
            ]
        },
    )
    assert _eval(state).decision != "confirmed"


def test_s19_consumed_call_not_reusable():
    """S19:同一证据消费一次后再次核验不得再确认(一次性)。"""
    questions = _expected_questions()
    meta = {
        "answers": [
            {
                "question": questions["questions"][0]["question"],
                "selected": [DELETE_CONFIRM_LABEL],
                "other": None,
            }
        ]
    }
    state = _state_with(
        tool_call_input=json.dumps(questions, ensure_ascii=False),
        metadata=meta,
    )
    first = _eval(state)
    assert first.decision == "confirmed"
    second = _eval(state)
    assert second.decision != "confirmed"


def test_s20_audit_log_contains_only_identifiers(caplog):
    """S20:审计日志只含用户/会话/目标类型与标识/结果/原因码,不含名称与答案。"""
    logger = logging.getLogger("test.delete_guard.audit")
    with caplog.at_level(logging.INFO, logger=logger.name):
        record_delete_audit(
            logger,
            user_id=USER_ID,
            session_id=SESSION_ID,
            target_type="calendar",
            target_id="entry-1",
            result="rejected",
            reason="confirmation_required",
        )
    assert len(caplog.records) == 1
    payload = json.dumps(
        {"msg": caplog.records[0].getMessage(), **caplog.records[0].__dict__},
        ensure_ascii=False,
        default=str,
    )
    assert USER_ID in payload
    assert SESSION_ID in payload
    assert "entry-1" in payload
    assert "周会" not in payload
    assert DELETE_CONFIRM_LABEL not in payload
