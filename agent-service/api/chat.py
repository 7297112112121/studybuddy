"""聊天通道端点：POST /chat SSE 会话流（Next→python 唯一入口的聊天半边）。

本文件为端点壳：协议模型 + 业务编排；传输编码归 sse 切面，会话编排归
sessions 切面；不触碰业务数据，不直接发 HTTP。
"""

from fastapi import APIRouter, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from agentscope.message import UserMsg

from api.agent_session import get_agent
from api.sse import stream_response

router = APIRouter()


class ChatRequest(BaseModel):
    session_id: str = Field(min_length=1, alias="sessionId")
    message: str = Field(min_length=1)


@router.post("/chat")
async def chat(
    request: ChatRequest,
    cookie: str | None = Header(default=None),
) -> StreamingResponse:
    """Cookie 头整条透传（better-auth 会话凭据）：只进凭据 holder 供工具
    回调，不落日志不入响应。"""
    agent = get_agent(request.session_id, cookie)
    return stream_response(agent, UserMsg(name="user", content=request.message))
