"""计划事件桥中间件（AXY-41，形态对齐 calendar_events.py）：工具写事件
载荷入 ToolChunk.metadata，中间件 on_acting 读并发——metadata 含计划
事件键即以契约 name/value 经会话事件流（RedisMessageBus）发出。设计
骨架——类与组合签名定型，实现归实现波次。

事件名与值形以 Next 侧 src/share/ai/plan-events.ts 契约为真值表。
"""

PLAN_CHANGED_EVENT = "plan_changed"
PLAN_DELETE_CONFIRM_EVENT = "plan_delete_confirm_requested"


class PlanEventBridgeMiddleware:
    """计划事件桥：on_acting 读工具产出 metadata，发布计划域 CUSTOM 事件。

    组合签名与 calendar_events.CalendarEventBridgeMiddleware 同构
    （bus + session_id 构造，on_acting 透传产出并按 metadata 扇出）。
    """

    def __init__(self, bus, session_id: str) -> None:
        self._bus = bus
        self._session_id = session_id

    async def on_acting(self, agent, input_kwargs: dict, next_handler):
        """读工具产出 → 发布计划事件 → 原样透传产出。实现归实现波次。"""
        raise NotImplementedError("TODO(AXY-41): 实现归实现波次")
