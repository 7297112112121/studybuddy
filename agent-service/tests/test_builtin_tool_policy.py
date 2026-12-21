"""内置工具策略单测(FIX-14):框架工作空间自带的 PowerShell 工具须在
回复前从 toolkit 移除,不再向模型暴露工具 schema。"""

from types import SimpleNamespace

import app as app_module
from agentscope.agent import ReActConfig
from agentscope.message import TextBlock, UserMsg
from agentscope.model import ChatModelBase, ChatResponse
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, Toolkit

from events.calendar import CalendarEventBridgeMiddleware
from events.classroom import ClassroomEventBridgeMiddleware
from events.plan import PlanEventBridgeMiddleware
from events.quiz import QuizEventBridgeMiddleware
from runtime.agent import StudyBuddyAgent
from runtime.tool_policy import BuiltinToolPolicyMiddleware


class RecordingModel(ChatModelBase):
    """假模型:记录本轮提供给模型的工具名并直接文本收尾。"""

    def __init__(self) -> None:
        super().__init__(
            credential=None,
            model="fake",
            parameters=ChatModelBase.Parameters(),
            stream=False,
        )
        self.formatter = SimpleNamespace(supported_input_media_types=set())
        self.offered_tool_names: list[str] = []

    async def _call_api(
        self,
        model_name,
        messages,
        tools=None,
        tool_choice=None,
        **kwargs,
    ):
        self.offered_tool_names = [
            item["function"]["name"] for item in (tools or [])
        ]
        return ChatResponse(
            content=[TextBlock(text="复述完成")],
            is_last=True,
        )


def _run_command(command: str) -> str:
    """执行命令。

    Args:
        command: 待执行命令
    """
    return "ok"


def _build_agent(model: RecordingModel) -> StudyBuddyAgent:
    toolkit = Toolkit(
        tools=[
            FunctionTool(_run_command, name="PowerShell"),
            FunctionTool(_run_command, name="other_tool"),
        ],
    )
    return StudyBuddyAgent(
        name="tester",
        system_prompt="test",
        model=model,
        toolkit=toolkit,
        middlewares=[BuiltinToolPolicyMiddleware()],
        state=AgentState(),
        react_config=ReActConfig(max_iters=2),
    )


async def test_powershell_tool_not_offered_to_model():
    """回复开始前移除 PowerShell,其余工具照常提供给模型。"""
    model = RecordingModel()
    agent = _build_agent(model)

    async for _ in agent.reply_stream(UserMsg(name="user", content="复述")):
        pass

    assert model.offered_tool_names == ["other_tool"]


async def test_agent_middlewares_include_builtin_tool_policy(monkeypatch):
    """应用中间件装配包含四域事件桥与内置工具策略中间件。"""

    async def fake_fetch(agent_id: str) -> bool:
        return False

    monkeypatch.setattr(app_module, "fetch_agent_memory_enabled", fake_fetch)

    middlewares = await app_module._agent_middlewares(
        "user-1", "agent-1", "session-1"
    )
    types = {type(middleware) for middleware in middlewares}

    assert BuiltinToolPolicyMiddleware in types
    assert types >= {
        CalendarEventBridgeMiddleware,
        ClassroomEventBridgeMiddleware,
        PlanEventBridgeMiddleware,
        QuizEventBridgeMiddleware,
    }