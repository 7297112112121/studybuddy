"""题库事件桥：AI 出题工具经会话事件流通知前端（形同构 calendar_events.py）。

桥接契约：quiz_generate 工具开始执行时发布 quiz_started（载荷取工具
入参的科目/章节）；工具回执 ToolChunk.metadata 携 quiz_changed/
quiz_failed 载荷时逐个发布。事件名与值形与 Next 侧
src/share/ai/bank-events.ts 契约逐字对齐（硬约束，改动须两侧同步）。
bus 由应用装配文件（app.py）以模块级 REDIS_BUS 闭包注入工厂——与
传入 create_app 的为同一实例（工厂实参仅 (user_id, agent_id,
session_id)，见 calendar_events.py 桥接契约说明）。

发布组合复用 calendar_events._publish_session_event（replay 日志追加
限长 + 带 _entry_id 实时扇出）。
"""

import json
import logging
from typing import Any, AsyncGenerator, Callable

from agentscope.event import CustomEvent
from agentscope.middleware import MiddlewareBase
from agentscope.tool import ToolChunk

from calendar_events import _publish_session_event

logger = logging.getLogger(__name__)

# 会话事件流 CUSTOM 事件名（与 Next 侧 bank-events.ts 契约逐字对齐）
QUIZ_STARTED_EVENT = "quiz_started"
QUIZ_CHANGED_EVENT = "quiz_changed"
QUIZ_FAILED_EVENT = "quiz_failed"

# 执行开始触发 quiz_started 的工具名
QUIZ_GENERATE_TOOL_NAME = "quiz_generate"

# 中间件消费的 quiz 事件键全集
_QUIZ_EVENT_KEYS = (QUIZ_CHANGED_EVENT, QUIZ_FAILED_EVENT)


def _quiz_events_of(metadata: dict[str, Any]) -> list[tuple[str, dict]]:
    """取 metadata 中的 quiz 事件载荷：仅认 quiz 事件键，其余键忽略。"""
    events: list[tuple[str, dict]] = []
    for key in _QUIZ_EVENT_KEYS:
        value = metadata.get(key)
        if isinstance(value, dict):
            events.append((key, value))
    return events


def _arguments_of(tool_call: Any) -> dict | None:
    """取工具调用入参映射：框架工具调用块 input 为 JSON 字符串（解析
    失败返回 None）；测试桩与部分路径以 arguments 映射携带，兼容两形。"""
    raw = getattr(tool_call, "input", None)
    if isinstance(raw, str):
        try:
            parsed = json.loads(raw)
        except ValueError:
            return None
        return parsed if isinstance(parsed, dict) else None
    arguments = getattr(tool_call, "arguments", None)
    return arguments if isinstance(arguments, dict) else None


def _started_payload_of(tool_call: Any) -> dict | None:
    """取 quiz_generate 工具调用入参中的开始事件载荷（科目/章节最小集）：
    非出题工具或入参不可解析返回 None。"""
    if getattr(tool_call, "name", None) != QUIZ_GENERATE_TOOL_NAME:
        return None
    arguments = _arguments_of(tool_call)
    if arguments is None:
        return None
    return {
        "subject": str(arguments.get("subject", "")),
        "chapter": str(arguments.get("chapter", "")),
    }


class QuizEventBridgeMiddleware(MiddlewareBase):
    """把出题工具的执行开始事件与回执事件发布到会话事件流。

    Args:
        message_bus (`MessageBus`):
            应用消息总线（app.py 模块级 REDIS_BUS 同一实例）。
        session_id (`str`):
            事件流所属会话 id（工厂实参透传）。
    """

    def __init__(self, message_bus: Any, session_id: str) -> None:
        """初始化桥中间件。

        Args:
            message_bus (`MessageBus`):
                用于发布 CustomEvent 的应用消息总线。
            session_id (`str`):
                发布目标会话 id。
        """
        self._bus = message_bus
        self._session_id = session_id

    async def on_acting(
        self,
        agent: Any,
        input_kwargs: dict,
        next_handler: Callable[..., AsyncGenerator],
    ) -> AsyncGenerator:
        """包裹工具执行：quiz_generate 开始时发布 quiz_started（载荷取
        工具入参科目/章节）；回执 ToolChunk.metadata 携 quiz 事件键时
        逐个发布；发布失败仅留痕不阻断工具回执（对话可用性优先）。

        Args:
            agent (`Agent`):
                执行中的 Agent 实例（桥不读状态，仅透传）。
            input_kwargs (`dict`):
                含 tool_call（ToolCallBlock）的工具执行入参。
            next_handler (`Callable[..., AsyncGenerator]`):
                下游中间件或核心工具执行逻辑。

        Yields:
            内层产出原样（ToolChunk | ToolResponse 等），不变形。
        """
        tool_call = input_kwargs.get("tool_call")
        started_payload = (
            _started_payload_of(tool_call) if tool_call is not None else None
        )
        if started_payload is not None:
            await self._publish(
                QUIZ_STARTED_EVENT,
                started_payload,
            )

        async for item in next_handler(**input_kwargs):
            if isinstance(item, ToolChunk) and item.metadata:
                for name, value in _quiz_events_of(item.metadata):
                    await self._publish(name, value)
            yield item

    async def _publish(self, name: str, value: dict) -> None:
        """发布单个会话事件：发布失败仅留痕不阻断（对话可用性优先）。"""
        try:
            await _publish_session_event(
                self._bus,
                self._session_id,
                CustomEvent(name=name, value=value).model_dump(mode="json"),
            )
            logger.info(
                "题库事件已发布 name=%s session_id=%s value=%s",
                name,
                self._session_id,
                value,
            )
        except Exception:  # pylint: disable=broad-except
            logger.exception(
                "题库事件发布失败 name=%s session_id=%s",
                name,
                self._session_id,
            )
