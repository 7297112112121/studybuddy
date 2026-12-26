"""AgentScope 对话模型调用采集中间件。

基于框架公开中间件钩子 `MiddlewareBase.on_model_call`，采集每次生成式
模型调用的输入、工具定义、输出与结束原因，并交给异步上报器；采集失败
不影响原模型调用结果与异常。

上下文用量汇出（USER-1）：每次调用快照落定后，将 chat 来源逐调用用量
经会话事件流 CUSTOM 事件发出（事件名与 Next 侧 chat-context-usage-events.ts
契约逐字对齐）；发布失败仅留痕，不阻断模型调用与事件流。
"""

from __future__ import annotations

import inspect
import logging
from datetime import datetime, timezone
from typing import Any, AsyncGenerator, Callable
from uuid import uuid4

from agentscope.event import CustomEvent
from agentscope.middleware import MiddlewareBase

from events.publish import publish_session_event
from observability.capture import build_model_call_snapshot
from observability.reporter import ModelCallReporter

logger = logging.getLogger(__name__)

# 会话事件流 CUSTOM 事件名（与 Next 侧 chat-context-use-events.ts 契约
# 逐字对齐，改动须两侧同步）
CONTEXT_USAGE_EVENT = "context_usage"


def _model_name(model: Any) -> str:
    name = getattr(model, "model", None) or getattr(model, "model_name", None)
    return str(name or type(model).__name__)


def _finish_reason(response: Any) -> str | None:
    value = getattr(response, "finished_reason", None)
    if value is None:
        return None
    return str(getattr(value, "value", value))


class ModelCallCaptureMiddleware(MiddlewareBase):
    """对话会话模型调用边界采集中间件。"""

    def __init__(
        self,
        *,
        user_id: str,
        agent_id: str | None,
        session_key: str,
        reporter: ModelCallReporter,
        message_bus: Any = None,
    ) -> None:
        self._user_id = user_id
        self._agent_id = agent_id
        self._session_key = session_key
        self._reporter = reporter
        # 会话事件发布通道（app.py 模块级 REDIS_BUS 同一实例）；缺省 None
        # = 不发布用量事件（测试与降级装配面）
        self._bus = message_bus

    async def _submit(
        self,
        *,
        call_id: str,
        model: str,
        started_at: datetime,
        completed_at: datetime | None,
        messages: Any,
        tools: Any,
        output: Any,
        finish_reason: str | None,
    ) -> None:
        try:
            snapshot = build_model_call_snapshot(
                call_id=call_id,
                source="chat",
                session_key=self._session_key,
                user_id=self._user_id,
                agent_id=self._agent_id,
                model=model,
                started_at=started_at,
                completed_at=completed_at,
                messages=messages,
                tools=tools,
                output=output,
                finish_reason=finish_reason,
            )
            self._reporter.submit(snapshot)
            # 用量汇出在本协程内 await 落日志，先于回复收尾事件进入
            # 会话 replay 日志（时序保证：Next 侧在 finish 后即退出消费）
            await self._publish_usage(snapshot)
        except Exception:  # noqa: BLE001
            logger.warning(
                "模型调用快照构建失败，已跳过 call_id=%s", call_id, exc_info=True
            )

    async def _publish_usage(self, snapshot: dict[str, Any]) -> None:
        """快照落定后汇出逐调用用量事件（best-effort）：用量计数缺失或
        发布失败仅留痕，不抛出、不阻断模型调用与事件流。"""
        if self._bus is None:
            return
        input_tokens = snapshot.get("inputTokens")
        output_tokens = snapshot.get("outputTokens")
        if not isinstance(input_tokens, int) or not isinstance(
            output_tokens, int
        ):
            return
        try:
            await publish_session_event(
                self._bus,
                self._session_key,
                CustomEvent(
                    name=CONTEXT_USAGE_EVENT,
                    value={
                        "callId": str(snapshot.get("callId", "")),
                        "inputTokens": input_tokens,
                        "outputTokens": output_tokens,
                    },
                ).model_dump(mode="json"),
            )
        except Exception:  # noqa: BLE001
            logger.warning(
                "上下文用量事件发布失败 session=%s call_id=%s",
                self._session_key,
                snapshot.get("callId", ""),
                exc_info=True,
            )

    async def on_model_call(
        self,
        agent: Any,
        input_kwargs: dict[str, Any],
        next_handler: Callable[..., Any],
    ) -> Any:
        """包装模型调用并异步提交快照；不改变原调用结果与异常。"""
        call_id = uuid4().hex
        started_at = datetime.now(timezone.utc)
        messages = input_kwargs.get("messages")
        tools = input_kwargs.get("tools")
        if tools is None:
            tools = []
        model_name = _model_name(input_kwargs.get("current_model"))
        try:
            result = await next_handler(**input_kwargs)
        except BaseException:
            await self._submit(
                call_id=call_id,
                model=model_name,
                started_at=started_at,
                completed_at=None,
                messages=messages,
                tools=tools,
                output=None,
                finish_reason=None,
            )
            raise
        if inspect.isasyncgen(result):
            return self._wrap_stream(
                result,
                call_id=call_id,
                model=model_name,
                started_at=started_at,
                messages=messages,
                tools=tools,
            )
        await self._submit(
            call_id=call_id,
            model=model_name,
            started_at=started_at,
            completed_at=datetime.now(timezone.utc),
            messages=messages,
            tools=tools,
            output=result,
            finish_reason=_finish_reason(result),
        )
        return result

    async def _wrap_stream(
        self,
        stream: AsyncGenerator[Any, None],
        *,
        call_id: str,
        model: str,
        started_at: datetime,
        messages: Any,
        tools: Any,
    ) -> AsyncGenerator[Any, None]:
        last_chunk: Any = None
        submitted = False
        try:
            async for chunk in stream:
                last_chunk = chunk
                yield chunk
        except BaseException:
            await self._submit(
                call_id=call_id,
                model=model,
                started_at=started_at,
                completed_at=datetime.now(timezone.utc),
                messages=messages,
                tools=tools,
                output=last_chunk,
                finish_reason=None,
            )
            submitted = True
            raise
        finally:
            if not submitted:
                finish_reason = (
                    _finish_reason(last_chunk) if last_chunk is not None else None
                )
                await self._submit(
                    call_id=call_id,
                    model=model,
                    started_at=started_at,
                    completed_at=datetime.now(timezone.utc),
                    messages=messages,
                    tools=tools,
                    output=last_chunk,
                    finish_reason=finish_reason,
                )