"""域事件桥装配单测(FIX-4):日历/计划/课堂代码/题库四域桥须全部挂入
agent 中间件,否则变更事件与删除确认卡片无法经会话流送达 Next 侧。"""

from app import _domain_event_middlewares
from events.calendar import CalendarEventBridgeMiddleware
from events.classroom import ClassroomEventBridgeMiddleware
from events.plan import PlanEventBridgeMiddleware
from events.quiz import QuizEventBridgeMiddleware


async def test_domain_event_middlewares_include_all_four_bridges():
    """工厂返回四域事件桥齐全。"""
    middlewares = await _domain_event_middlewares(
        "user-1", "agent-1", "session-1"
    )

    assert {type(middleware) for middleware in middlewares} == {
        CalendarEventBridgeMiddleware,
        PlanEventBridgeMiddleware,
        ClassroomEventBridgeMiddleware,
        QuizEventBridgeMiddleware,
    }