"""服务端工作空间策略单测(FIX-16):工作空间不产出内置工具、不注入
工作空间系统提示,应用装配服务端工作空间管理器。"""

import app as app_module
from events.calendar import CalendarEventBridgeMiddleware
from events.classroom import ClassroomEventBridgeMiddleware
from events.plan import PlanEventBridgeMiddleware
from events.quiz import QuizEventBridgeMiddleware
from runtime.workspace import ServerWorkspaceManager


async def test_server_workspace_manager_hides_builtin_tools(tmp_path):
    """服务端工作空间不产出任何内置工具。"""
    manager = ServerWorkspaceManager(basedir=str(tmp_path))
    try:
        workspace = await manager.get_workspace(
            "user-1", "agent-1", "session-1"
        )

        assert await workspace.list_tools() == []
    finally:
        await manager.close_all()


async def test_server_workspace_manager_hides_instructions(tmp_path):
    """服务端工作空间不注入工作空间系统提示。"""
    manager = ServerWorkspaceManager(basedir=str(tmp_path))
    try:
        workspace = await manager.get_workspace(
            "user-1", "agent-1", "session-1"
        )

        assert await workspace.get_instructions() == ""
    finally:
        await manager.close_all()


def test_app_uses_server_workspace_manager():
    """应用装配的管理器为服务端工作空间管理器。"""
    assert isinstance(
        app_module.app.state.workspace_manager,
        ServerWorkspaceManager,
    )


async def test_agent_middlewares_keep_domain_bridges(monkeypatch):
    """应用中间件装配保留四域事件桥。"""

    async def fake_fetch(agent_id: str) -> bool:
        return False

    monkeypatch.setattr(app_module, "fetch_agent_memory_enabled", fake_fetch)

    middlewares = await app_module._agent_middlewares(
        "user-1", "agent-1", "session-1"
    )
    types = {type(middleware) for middleware in middlewares}

    assert types >= {
        CalendarEventBridgeMiddleware,
        ClassroomEventBridgeMiddleware,
        PlanEventBridgeMiddleware,
        QuizEventBridgeMiddleware,
    }