"""简答批改端点（AXY-46，轻量批改通道裁决；AXY-51 绑定语义改造）：
非会话单次请求响应。鉴权复用框架会话校验（依赖 get_current_user_id，
app.py dependency_overrides 已替换为 better-auth Cookie 校验）；模型构造
走框架运行时模式（resolve_credential → CredentialFactory.from_dict →
get_chat_model_class，与 agentscope/app/_service/_model.py 同款）；批改
消息由绑定 agent 的 system_prompt（经 access 服务跨属主解析）+ 批改任务
+ JSON 输出契约组装（固定提示词模板已退役，AXY-51 D-05）；python 无持久
层，批改结果回传 Next 落库（ADR-0034），本端点零存储。
"""

import json
import logging
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ValidationError

from agentscope.app.access import ResourceKind
from agentscope.app.deps import get_current_user_id, get_resource_access_service
from agentscope.credential import CredentialFactory
from agentscope.message import UserMsg
from observability.capture import build_model_call_snapshot
from observability.reporter import get_reporter

logger = logging.getLogger(__name__)

grading_router = APIRouter(tags=["grading"])


class ChatModelConfigIn(BaseModel):
    """批改用模型配置（零镜像形，与 Next chatCreateSession 同源）。"""

    type: str
    credential_id: str
    model: str
    model_class: str = ""
    parameters: dict = {}


class GradingPointOut(BaseModel):
    """逐点点评条目（AI 协议面）：要点文本 + 答上/未答上 + 点评。"""

    answered: bool
    point_text: str
    comment: str


class GradingRequest(BaseModel):
    """批改请求载荷：agent_id（绑定 agent，读其 system_prompt 组批改消息，
    AXY-51）+ chat_model_config + 题干 + 答案要点 + 学生作答。"""

    agent_id: str
    chat_model_config: ChatModelConfigIn
    stem: str
    key_points: list[str]
    answer: str


# 逐点批改消息组装（AXY-51 D-05 退役固定提示词模板）：绑定 agent 的
# system_prompt + 批改任务指令 + JSON 输出契约（契约随任务注入，非独立
# 固定提示词通道）；agent 本体经 access 服务跨属主解析（2.0.12 实装
# get_resource，不可见归 404 由调用面归一 503）。


_GRADING_TASK_TEMPLATE = (
    "你是阅卷助手。请根据题目与参考要点，逐条评判学生作答是否答上该要点,"
    "并对每个要点给出一句简短点评。\n"
    "题目：{stem}\n"
    "参考要点：\n{key_points}\n"
    "学生作答：{answer}\n"
    "只输出一个 JSON 数组，不要输出任何其他内容，格式为：\n"
    '[{{"point_text": "要点原文", "answered": true或false, "comment": "一句话点评"}}]'
)


async def _build_grading_message(
    agent_id: str,
    stem: str,
    key_points: list[str],
    answer: str,
    user_id: str,
    access,
) -> str:
    """组装批改用户消息：绑定 agent system_prompt（跨属主解析，若有）
    + 批改任务 + JSON 输出契约（逐点单一档，D-05 语义不变）。"""
    view = await access.get_resource(user_id, ResourceKind.AGENT, agent_id)
    persona = view.data.system_prompt.strip()
    lines = "\n".join(f"- {point}" for point in key_points)
    task = _GRADING_TASK_TEMPLATE.format(
        stem=stem, key_points=lines, answer=answer
    )
    return f"{persona}\n\n{task}" if persona else task


def _response_text(response) -> str:
    """取模型回执全文：ChatResponse.content 的 TextBlock 消费面拼合。"""
    parts = []
    for block in response.content:
        if isinstance(block, dict):
            if block.get("type") == "text":
                parts.append(block.get("text", ""))
        elif getattr(block, "type", None) == "text":
            parts.append(getattr(block, "text", ""))
    return "\n".join(parts)


def _extract_json_array(text: str) -> list:
    """从模型输出提取 JSON 数组（容忍 ```json 代码围栏与前后缀文本）。"""
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.strip("`")
        if cleaned.startswith("json"):
            cleaned = cleaned[4:]
    start, end = cleaned.find("["), cleaned.rfind("]")
    if start == -1 or end == -1 or end < start:
        raise ValueError("grading output has no JSON array")
    return json.loads(cleaned[start : end + 1])


def _finish_reason(response) -> str | None:
    value = getattr(response, "finished_reason", None)
    if value is None:
        return None
    return str(getattr(value, "value", value))


def _submit_grading_snapshot(
    *,
    call_id: str,
    session_key: str,
    user_id: str,
    agent_id: str,
    model: str,
    started_at: datetime,
    completed_at: datetime | None,
    messages: list,
    output,
    finish_reason: str | None,
) -> None:
    try:
        snapshot = build_model_call_snapshot(
            call_id=call_id,
            source="grading",
            session_key=session_key,
            user_id=user_id,
            agent_id=agent_id,
            model=model,
            started_at=started_at,
            completed_at=completed_at,
            messages=messages,
            tools=[],
            output=output,
            finish_reason=finish_reason,
        )
        get_reporter().submit(snapshot)
    except Exception:  # noqa: BLE001
        logger.warning("批改模型调用快照上报失败 call_id=%s", call_id, exc_info=True)


@grading_router.post("/grading")
async def grade_short_answer(
    request: GradingRequest,
    user_id: str = Depends(get_current_user_id),
    access=Depends(get_resource_access_service),
) -> dict:
    """逐点批改：模型单次生成 → 结构化解析（points[]）→ 回执 JSON。

    解析不合规归一 422；模型/凭据异常归一 503。判定值由 Next 侧
    deriveShortAnswerVerdict 推导，本端点只回逐点数据。
    """
    config = request.chat_model_config
    call_id = uuid4().hex
    session_key = uuid4().hex
    started_at = datetime.now(timezone.utc)
    messages = None
    attempted = False
    try:
        # 模型构造（框架运行时模式，agentscope/app/_service/_model.py 同款）
        credential_record = await access.resolve_credential(
            user_id, config.credential_id
        )
        credential = CredentialFactory.from_dict(credential_record.data)
        model_cls = credential.get_chat_model_class()
        parameters = (
            model_cls.Parameters(**config.parameters) if config.parameters else None
        )
        model = model_cls(
            credential=credential,
            model=config.model,
            parameters=parameters,
            stream=False,
        )
        messages = [UserMsg(name="student", content=await _build_grading_message(
            request.agent_id, request.stem, request.key_points,
            request.answer, user_id, access))]
        attempted = True
        response = await model(messages)
    except Exception as error:
        if attempted and messages is not None:
            _submit_grading_snapshot(
                call_id=call_id,
                session_key=session_key,
                user_id=user_id,
                agent_id=request.agent_id,
                model=config.model,
                started_at=started_at,
                completed_at=None,
                messages=messages,
                output=None,
                finish_reason=None,
            )
        raise HTTPException(status_code=503, detail="GRADING_UNAVAILABLE") from error

    _submit_grading_snapshot(
        call_id=call_id,
        session_key=session_key,
        user_id=user_id,
        agent_id=request.agent_id,
        model=config.model,
        started_at=started_at,
        completed_at=datetime.now(timezone.utc),
        messages=messages,
        output=response,
        finish_reason=_finish_reason(response),
    )

    try:
        items = _extract_json_array(_response_text(response))
        if not items:
            raise ValueError("grading output has no points")
        points = [GradingPointOut.model_validate(item) for item in items]
    except (ValueError, ValidationError) as error:
        raise HTTPException(status_code=422, detail="GRADING_INVALID_OUTPUT") from error

    return {
        "points": [
            {
                "answered": point.answered,
                "pointText": point.point_text,
                "comment": point.comment,
            }
            for point in points
        ]
    }
