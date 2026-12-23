"""删除确认证据校验模块(AXY-67,D-08)。

三域删除工具共用:首次调用生成单题 AskUser 确认题(服务端生成、模型须
逐字调用),在同回复的 AskUser tool_call/tool_result 中校验用户答案作为
唯一确认证据;证据有效才允许调用删除写端点。意图与已消费记录存于框架
AgentState.middle_context(随会话持久化,无新表/Redis)。

审计日志(EV-05):仅记录 user_id/session_id/target_type/target_id/result/
reason,严禁记录目标名称、选项、答案正文或 other 自由文本。
"""

import json
from dataclasses import dataclass
from typing import Any, Literal

from agentscope.tool import AskUserMetadata

DELETE_CONFIRM_LABEL = "确认删除"
DELETE_CANCEL_LABEL = "取消"

PENDING_INTENT_KEY = "ask_user_delete_pending"
CONSUMED_CALLS_KEY = "ask_user_delete_consumed"

TargetType = Literal["calendar", "plan", "classroom"]
EvidenceDecision = Literal[
    "confirmed",
    "cancelled",
    "other",
    "invalid",
    "missing",
]

_TARGET_TYPE_LABELS: dict[str, str] = {
    "calendar": "日程",
    "plan": "计划",
    "classroom": "课堂代码",
}


@dataclass(frozen=True)
class DeleteTarget:
    """删除目标规范信息(来自 Next 只读端点、属主=当前会话用户)。"""

    target_type: TargetType
    target_id: str
    name: str


@dataclass(frozen=True)
class DeleteEvidence:
    """证据校验结论:decision 决定是否可执行删除。"""

    decision: EvidenceDecision
    reason: str
    tool_call_id: str | None = None


def build_delete_confirmation_questions(target: DeleteTarget) -> dict[str, Any]:
    """生成单题 AskUserParams dict:题干写明对象类型与名称,context 含
    名称与标识绑定目标,选项固定 确认删除/取消(不含其他),单选。"""
    type_label = _TARGET_TYPE_LABELS[target.target_type]
    return {
        "questions": [
            {
                "question": f"确定删除{type_label}「{target.name}」吗?",
                "header": "删除确认",
                "context": (
                    f"待删除{type_label}:{target.name}({target.target_id})。"
                    "删除后无法恢复。"
                ),
                "options": [
                    {
                        "label": DELETE_CONFIRM_LABEL,
                        "description": f"确认删除这个{type_label}",
                    },
                    {
                        "label": DELETE_CANCEL_LABEL,
                        "description": f"保留这个{type_label}",
                    },
                ],
                "multi_select": False,
            }
        ]
    }


def build_pending_intent(
    reply_id: str, target: DeleteTarget, questions: dict[str, Any]
) -> dict[str, Any]:
    """构造待确认意图(middle_context 载荷):reply_id + 目标规范信息 +
    服务端生成的预期 questions。"""
    return {
        "reply_id": reply_id,
        "target_type": target.target_type,
        "target_id": target.target_id,
        "name": target.name,
        "questions": questions,
    }


def resolve_reply_agent_name(state: Any) -> str:
    """从状态上下文中解析当前回复所属 assistant 消息的作者名(工具侧
    不掌握 agent 名称,按 reply_id + assistant 角色回溯)。"""
    return next(
        (
            message.name
            for message in reversed(state.context)
            if message.id == state.reply_id and message.role == "assistant"
        ),
        "",
    )


def check_delete_evidence(
    *,
    state: Any,
    agent_name: str,
    reply_id: str,
    target: DeleteTarget,
    expected_questions: dict[str, Any],
) -> DeleteEvidence:
    """在当前回复的 AskUser tool_call/tool_result 中校验确认证据。

    仅 tool_call 入参与 expected_questions 逐字一致、同 id tool_result
    state=success 且 metadata 通过 AskUserMetadata 校验,单题题干逐字匹配且
    selected==["确认删除"]、other 空时判 confirmed;取消/其他/无结果/参数
    不一致/已消费均不为 confirmed。
    """
    if state.reply_id != reply_id:
        return DeleteEvidence("missing", "reply_mismatch", None)
    if build_delete_confirmation_questions(target) != expected_questions:
        return DeleteEvidence("invalid", "target_mismatch", None)
    message = state.get_reply_message(agent_name)
    if message is None:
        return DeleteEvidence("missing", "no_reply_message", None)
    tool_calls = message.get_content_blocks("tool_call")
    results = message.get_content_blocks("tool_result")
    consumed = list(state.middle_context.get(CONSUMED_CALLS_KEY, []))

    expected_question = expected_questions["questions"][0]["question"]
    for call in tool_calls:
        if call.name != "AskUser":
            continue
        try:
            call_input = json.loads(call.input)
        except (TypeError, ValueError):
            return DeleteEvidence("invalid", "questions_unparseable", call.id)
        if call_input != expected_questions:
            return DeleteEvidence("invalid", "questions_mismatch", call.id)
        result = next(
            (item for item in results if item.id == call.id and item.name == "AskUser"),
            None,
        )
        if result is None:
            return DeleteEvidence("missing", "no_tool_result", call.id)
        if str(result.state) != "success":
            return DeleteEvidence("invalid", "result_not_success", call.id)
        if call.id in consumed:
            return DeleteEvidence("invalid", "already_consumed", call.id)
        try:
            metadata = AskUserMetadata.model_validate(result.metadata)
        except Exception:
            return DeleteEvidence("invalid", "metadata_invalid", call.id)
        if len(metadata.answers) != 1:
            return DeleteEvidence("invalid", "answer_count_mismatch", call.id)
        answer = metadata.answers[0]
        if answer.question != expected_question:
            return DeleteEvidence("invalid", "answer_question_mismatch", call.id)
        other = (answer.other or "").strip()
        selected = list(answer.selected)
        if selected == [DELETE_CONFIRM_LABEL] and other == "":
            state.middle_context.setdefault(CONSUMED_CALLS_KEY, []).append(call.id)
            return DeleteEvidence("confirmed", "confirmed_by_user", call.id)
        if selected == [DELETE_CANCEL_LABEL] and other == "":
            return DeleteEvidence("cancelled", "cancelled_by_user", call.id)
        if other != "" and not selected:
            return DeleteEvidence("other", "other_answer", call.id)
        return DeleteEvidence("invalid", "unrecognized_answer", call.id)
    return DeleteEvidence("missing", "no_ask_user_call", None)


def record_delete_audit(
    logger: Any,
    *,
    user_id: str,
    session_id: str,
    target_type: str,
    target_id: str,
    result: str,
    reason: str,
) -> None:
    """写删除核验结构化审计日志(EV-05:仅标识与原因码,无敏感正文)。"""
    logger.info(
        "delete_guard_audit",
        extra={
            "user_id": user_id,
            "session_id": session_id,
            "target_type": target_type,
            "target_id": target_id,
            "result": result,
            "reason": reason,
        },
    )