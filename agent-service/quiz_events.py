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

from typing import Any, AsyncGenerator, Callable

from agentscope.middleware import MiddlewareBase

from calendar_events import _publish_session_event

# 会话事件流 CUSTOM 事件名（与 Next 侧 bank-events.ts 契约逐字对齐）
QUIZ_STARTED_EVENT = "quiz_started"
QUIZ_CHANGED_EVENT = "quiz_changed"
QUIZ_FAILED_EVENT = "quiz_failed"

# 执行开始触发 quiz_started 的工具名
QUIZ_GENERATE_TOOL_NAME = "quiz_generate"

# 中间件消费的 quiz 事件键全集
_QUIZ_EVENT_KEYS = (QUIZ_CHANGED_EVENT, QUIZ_FAILED_EVENT)


class QuizEventBridgeMiddleware(MiddlewareBase):
    """把出题工具的执行开始事件与回执事件发布到会话事件流。

    Args:
        message_bus (`MessageBus`):
            应用消息总线（app.py 模块级 REDIS_BUS 同一实例）。
        session_id (`str`):
            事件流所属会话 id（工厂实参透传）。
    """

    def __init__(self, message_bus: Any, session_id: str) -> None:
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
        逐个发布；发布失败仅留痕不阻断工具回执（对话可用性优先）。"""
        # TODO: 实现归编码阶段（开始事件从 input_kwargs 的 tool_call
        # 取工具名与入参；回执事件从 ToolChunk.metadata 取载荷）
        async for item in next_handler(**input_kwargs):
            yield item
