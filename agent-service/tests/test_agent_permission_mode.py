"""应用定制 Agent 权限模式单测(FIX-14):Web 端无用户确认通道,内置工作
区工具默认 ASK 会产出 REQUIRE_USER_CONFIRM 并让回合永久停在 asking。"""

import json
from types import SimpleNamespace

from agentscope.agent import ReActConfig
from agentscope.event import (
    ReplyEndEvent,
    ReplyFinishedReason,
    RequireUserConfirmEvent,
    ToolResultEndEvent,
)
from agentscope.message import (
    TextBlock,
    ToolCallBlock,
    ToolResultState,
    UserMsg,
)
from agentscope.model import ChatModelBase, ChatResponse
from agentscope.permission import PermissionMode
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, Toolkit

from runtime.agent import StudyBuddyAgent


class FakeModel(ChatModelBase):
    """假模型:首轮发起 PowerShell 工具调用,次轮按通用回复收尾。"""

    def __init__(self) -> None:
        super().__init__(
            credential=None,
            model="fake",
            parameters=ChatModelBase.Parameters(),
            stream=False,
        )
        self.formatter = SimpleNamespace(supported_input_media_types=set())
        self.calls = 0

    async def _call_api(
        self,
        model_name,
        messages,
        tools=None,
        tool_choice=None,
        **kwargs,
    ):
        self.calls += 1
        if self.calls == 1:
            return ChatResponse(
                content=[
                    ToolCallBlock(
                        id="call-1",
                        name="PowerShell",
                        input=json.dumps({"command": "Get-ChildItem"}),
                    ),
                ],
                is_last=True,
            )
        return ChatResponse(
            content=[TextBlock(text="这是文件内容的复述。")],
            is_last=True,
        )


def _power_shell(command: str) -> str:
    """执行 PowerShell 命令。

    Args:
        command: 待执行命令
    """
    return "ok"


def _build_agent() -> StudyBuddyAgent:
    return StudyBuddyAgent(
        name="tester",
        system_prompt="test",
        model=FakeModel(),
        toolkit=Toolkit(tools=[FunctionTool(_power_shell, name="PowerShell")]),
        state=AgentState(),
        react_config=ReActConfig(max_iters=4),
    )


def test_agent_sets_dont_ask_permission_mode():
    """新会话默认权限上下文经定制 Agent 构造后切换为 dont_ask。"""
    agent = _build_agent()

    assert agent.state.permission_context.mode == PermissionMode.DONT_ASK


async def test_ask_tool_call_is_denied_and_reply_completes():
    """ASK 工具调用不再产出确认事件挂起,转为 DENY 后回合正常收尾。"""
    agent = _build_agent()
    events = []

    async for event in agent.reply_stream(UserMsg(name="user", content="复述")):
        events.append(event)

    denied = [
        event
        for event in events
        if isinstance(event, ToolResultEndEvent)
        and event.state == ToolResultState.DENIED
    ]
    reply_end = [event for event in events if isinstance(event, ReplyEndEvent)]
    assert not any(
        isinstance(event, RequireUserConfirmEvent) for event in events
    )
    assert len(denied) == 1
    assert len(reply_end) == 1
    assert reply_end[0].finished_reason == ReplyFinishedReason.COMPLETED