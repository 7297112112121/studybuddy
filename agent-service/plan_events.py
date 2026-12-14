"""计划事件桥：AI 计划写工具成功后经会话事件流通知前端（AXY-41，形态
对齐 calendar_events.py，域词汇独立不与日历域共用）。

工具闭包不可直达事件通道——框架既定形为 on_acting 中间件发 CustomEvent
（先例：calendar_events.CalendarEventBridgeMiddleware 与
agentscope.app.middleware.StateChangeMiddleware 的 team-tool 臂）。桥接
契约：工具把事件载荷写入 ToolChunk.metadata（键为下方事件名常量），本
中间件 on_acting 透传产出，对 metadata 中的计划事件键逐个经
_publish_session_event 发出；无计划事件键的产出零发布。事件名与值形与
Next 侧 src/share/ai/plan-events.ts 契约逐字对齐（硬约束，改动须两侧
同步）。bus 由应用装配文件以模块级 REDIS_BUS 闭包注入工厂——与传入
create_app 的为同一实例。

发布组合全公共面（开发者裁定，同 calendar_events）：以公共 MessageBusKeys
+ 总线 log_append/publish 复刻等价语义——replay 日志追加（限长）+ 带
_entry_id 实时扇出。
"""

import logging
from typing import Any, AsyncGenerator, Callable

from agentscope.app.message_bus import MessageBusKeys
from agentscope.event import CustomEvent
from agentscope.middleware import MiddlewareBase
from agentscope.tool import ToolChunk

logger = logging.getLogger(__name__)

# 会话事件流 CUSTOM 事件名（与 Next 侧 plan-events.ts 契约逐字对齐）
PLAN_CHANGED_EVENT = "plan_changed"
PLAN_DELETE_CONFIRM_EVENT = "plan_delete_confirm_requested"

# 中间件消费的计划事件键全集
_PLAN_EVENT_KEYS = (PLAN_CHANGED_EVENT, PLAN_DELETE_CONFIRM_EVENT)


async def _publish_session_event(
    bus: Any,
    session_id: str,
    event: dict,
) -> str:
    """会话事件发布组合（全公共面等价实现，语义=replay 追加+实时扇出）：
    以公共 MessageBusKeys + 总线 log_append/publish 复刻私有薄组合——
    事件追加会话 replay 日志（限长）后带 _entry_id 实时扇出。

    Args:
        bus (`MessageBus`):
            应用消息总线（公共 log_append/publish 面）。
        session_id (`str`):
            事件流所属会话 id。
        event (`dict`):
            JSON-serializable 事件载荷。

    Returns:
        `str`: replay 日志分配的条目 id。
    """
    key = MessageBusKeys.session_events(session_id)
    entry_id = await bus.log_append(
        key,
        event,
        max_len=MessageBusKeys.SESSION_REPLAY_MAX_LEN,
    )
    await bus.publish(key, {**event, "_entry_id": entry_id})
    return entry_id


def _plan_events_of(metadata: dict[str, Any]) -> list[tuple[str, dict]]:
    """取 metadata 中的计划事件载荷：仅认计划事件键，其余键忽略。"""
    events: list[tuple[str, dict]] = []
    for key in _PLAN_EVENT_KEYS:
        value = metadata.get(key)
        if isinstance(value, dict):
            events.append((key, value))
    return events


class PlanEventBridgeMiddleware(MiddlewareBase):
    """把工具产出 metadata 中的计划事件载荷发布到会话事件流。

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
        """包裹工具执行：透传内层产出，对 ToolChunk.metadata 中的计划
        事件键逐个构造 CustomEvent 经 _publish_session_event 发出；发布
        失败仅留痕不阻断工具回执（对话可用性优先）。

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
        async for item in next_handler(**input_kwargs):
            if isinstance(item, ToolChunk):
                for name, value in _plan_events_of(item.metadata):
                    try:
                        await _publish_session_event(
                            self._bus,
                            self._session_id,
                            CustomEvent(name=name, value=value).model_dump(
                                mode="json",
                            ),
                        )
                        logger.info(
                            "计划事件已发布 name=%s session_id=%s value=%s",
                            name,
                            self._session_id,
                            value,
                        )
                    except Exception:  # pylint: disable=broad-except
                        logger.exception(
                            "计划事件发布失败 name=%s session_id=%s",
                            name,
                            self._session_id,
                        )
            yield item
