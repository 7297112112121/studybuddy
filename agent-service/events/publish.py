"""会话事件发布公共形：replay 日志追加（限长）+ 带 _entry_id 实时扇出。

全公共面（开发者裁定）：以公共 MessageBusKeys + 总线 log_append/publish
复刻等价语义，四域事件桥共用此单一来源。
"""

from typing import Any

from agentscope.app.message_bus import MessageBusKeys


async def publish_session_event(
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