"""聊天通道端点：POST /chat SSE 会话流（Next→python 唯一入口的聊天半边）。

会话态为进程内存字典（storage 归属待第 2 轮裁决，暂试点同形）；Cookie 头
整条透传进会话凭据 holder（会话令牌透传裁决），工具接线轮由 toolkit 闭包
消费；本文件不触碰业务数据，不直接发 HTTP。
"""

import asyncio
import json
from collections.abc import AsyncGenerator, AsyncIterator
from dataclasses import dataclass, field
from typing import Any

from fastapi import APIRouter, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from agentscope.agent import Agent
from agentscope.message import UserMsg

from agent.chat import build_chat_agent

HEARTBEAT_INTERVAL_SECONDS = 30

router = APIRouter()


@dataclass
class SessionRecord:
    """会话记录：Agent 承载对话记忆；credential 为每请求刷新的凭据 holder
    （会话令牌透传裁决落点，工具接线轮由 toolkit 闭包消费）。"""

    agent: Agent
    credential: dict[str, str] = field(default_factory=dict)


SESSIONS: dict[str, SessionRecord] = {}


def get_agent(session_id: str, cookie: str | None) -> Agent:
    """按会话取 Agent：对话记忆由 Agent 自身状态承载；Cookie 头每请求
    刷新进凭据 holder，Agent 不重建（保记忆）。"""
    record = SESSIONS.get(session_id)
    if record is None:
        record = SessionRecord(agent=build_chat_agent())
        SESSIONS[session_id] = record
    if cookie is not None:
        record.credential["cookie"] = cookie
    return record.agent


class ChatRequest(BaseModel):
    session_id: str = Field(min_length=1, alias="sessionId")
    message: str = Field(min_length=1)


async def sse_frames(events: AsyncIterator[Any]) -> AsyncGenerator[str, None]:
    """把事件流转成 SSE 帧（data: {json}\n\n），间隔注释帧心跳防代理缓冲。

    流结束且未收到 REPLY_END 帧即回复停靠（park），等待外部执行回传恢复，
    不能把每个流结束都当成回复完成（机制为工具接线轮 park/resume 预留）。"""
    queue: asyncio.Queue = asyncio.Queue()

    async def pump() -> None:
        try:
            async for event in events:
                await queue.put(event)
            await queue.put(None)
        except BaseException as error:
            await queue.put(error)

    pump_task = asyncio.create_task(pump())
    try:
        while True:
            get_task = asyncio.create_task(queue.get())
            done, _ = await asyncio.wait(
                {get_task}, timeout=HEARTBEAT_INTERVAL_SECONDS
            )
            if not done:
                get_task.cancel()
                yield ": heartbeat\n\n"
                continue
            event = get_task.result()
            if event is None:
                break
            if isinstance(event, BaseException):
                raise event
            payload = event.model_dump(mode="json")
            yield f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"
    finally:
        pump_task.cancel()


def stream_response(agent: Agent, inputs: Any) -> StreamingResponse:
    return StreamingResponse(
        sse_frames(agent.reply_stream(inputs)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/chat")
async def chat(
    request: ChatRequest,
    cookie: str | None = Header(default=None),
) -> StreamingResponse:
    """Cookie 头整条透传（better-auth 会话凭据）：只进凭据 holder 供工具
    回调，不落日志不入响应。"""
    agent = get_agent(request.session_id, cookie)
    return stream_response(agent, UserMsg(name="user", content=request.message))
