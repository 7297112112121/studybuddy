"""SSE 传输编码切面：事件流 → SSE 文本帧（data: {json}\\n\\n），心跳防代
理缓冲。纯编码零业务，端点家族共用（/chat 与工具接线轮的
/chat/external-result）。"""

import asyncio
import json
from collections.abc import AsyncGenerator, AsyncIterator
from typing import Any

from fastapi.responses import StreamingResponse

from agentscope.agent import Agent

HEARTBEAT_INTERVAL_SECONDS = 30


async def sse_frames(events: AsyncIterator[Any]) -> AsyncGenerator[str, None]:
    """把事件流转成 SSE 帧（data: {json}\\n\\n），间隔注释帧心跳防代理缓冲。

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
