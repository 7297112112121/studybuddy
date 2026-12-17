"""简答批改端点（AXY-46，轻量批改通道裁决）：非会话单次请求响应。

鉴权复用框架会话校验（依赖 get_current_user_id，app.py dependency_overrides
已替换为 better-auth Cookie 校验）；模型构造走框架运行时模式
（resolve_credential → CredentialFactory.from_dict → get_chat_model_class，
与 agentscope/app/_service/_model.py 同款）；python 无持久层，批改结果
回传 Next 落库（ADR-0034），本端点零存储。
"""

import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ValidationError

from agentscope.app.deps import get_current_user_id, get_resource_access_service
from agentscope.credential import CredentialFactory
from agentscope.message import UserMsg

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
    """批改请求载荷：chat_model_config + 题干 + 答案要点 + 学生作答。"""

    chat_model_config: ChatModelConfigIn
    stem: str
    key_points: list[str]
    answer: str


# 逐点批改提示词（D-05 单一档：全要点同一评判标准，无宽严分档）。
_GRADING_PROMPT_TEMPLATE = (
    "你是阅卷助手。请根据题目与参考要点，逐条评判学生作答是否答上该要点,"
    "并对每个要点给出一句简短点评。\n"
    "题目：{stem}\n"
    "参考要点：\n{key_points}\n"
    "学生作答：{answer}\n"
    "只输出一个 JSON 数组，不要输出任何其他内容，格式为：\n"
    '[{{"point_text": "要点原文", "answered": true或false, "comment": "一句话点评"}}]'
)


def _grading_prompt(stem: str, key_points: list[str], answer: str) -> str:
    lines = "\n".join(f"- {point}" for point in key_points)
    return _GRADING_PROMPT_TEMPLATE.format(
        stem=stem, key_points=lines, answer=answer
    )


def _response_text(response) -> str:
    """取模型回执全文：ChatResponse.content 的 TextBlock 消费面拼合。"""
    return "\n".join(
        block.get("text", "")
        for block in response.content
        if isinstance(block, dict) and block.get("type") == "text"
    )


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
        )
        response = await model([UserMsg(name="student", content=_grading_prompt(
            request.stem, request.key_points, request.answer))])
    except Exception as error:
        raise HTTPException(status_code=503, detail="GRADING_UNAVAILABLE") from error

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
