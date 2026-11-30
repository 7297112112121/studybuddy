"""会话编排切面：按会话取 Agent（缓存复用）与凭据 holder 每请求刷新；
创建职责委托工厂（注入点默认纯聊天工厂），本切面不含 agent 组装逻辑。
会话态为进程内存字典（storage 归属待第 2 轮裁决）。"""

from collections.abc import Callable
from dataclasses import dataclass, field

from agentscope.agent import Agent

from agent.chat import create_chat_agent


@dataclass
class SessionRecord:
    """会话记录：Agent 承载对话记忆；credential 为每请求刷新的凭据 holder
    （会话令牌透传裁决落点，工具接线轮由 toolkit 闭包消费）。"""

    agent: Agent
    credential: dict[str, str] = field(default_factory=dict)


SESSIONS: dict[str, SessionRecord] = {}


def get_agent(
    session_id: str,
    cookie: str | None,
    factory: Callable[[], Agent] = create_chat_agent,
) -> Agent:
    """按会话取 Agent：对话记忆由 Agent 自身状态承载；Cookie 头每请求
    刷新进凭据 holder，Agent 不重建（保记忆）；创建全委托工厂注入点。"""
    record = SESSIONS.get(session_id)
    if record is None:
        record = SessionRecord(agent=factory())
        SESSIONS[session_id] = record
    if cookie is not None:
        record.credential["cookie"] = cookie
    return record.agent
