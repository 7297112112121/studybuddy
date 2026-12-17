"""简答批改端点（AXY-46，轻量批改通道裁决）：非会话单次请求响应。

鉴权复用框架会话校验（依赖 get_current_user_id，app.py dependency_overrides
已替换为 better-auth Cookie 校验）；模型构造走框架运行时模式
（resolve_credential → CredentialFactory.from_dict → get_chat_model_class，
与 agentscope/app/_service/_model.py 同款）；python 无持久层，批改结果
回传 Next 落库（ADR-0034），本端点零存储。
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from agentscope.app.deps import get_current_user_id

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


@grading_router.post("/grading")
async def grade_short_answer(
    request: GradingRequest,
    user_id: str = Depends(get_current_user_id),
) -> dict:
    """逐点批改：模型单次生成 → 结构化解析（points[]）→ 回执 JSON。

    解析不合规归一 422；模型/凭据异常归一 503。判定值由 Next 侧
    deriveShortAnswerVerdict 推导，本端点只回逐点数据。
    TODO(AXY-46): 实现批改主体（plan_and_implement）。
    """
    raise NotImplementedError
