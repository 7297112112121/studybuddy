"""只需聊天的 ReAct agent 组装：无 toolkit，model/credential 就地装配。

会话生命周期归上层，此处不持状态。
"""

import os

from pydantic import SecretStr

from agentscope.agent import Agent
from agentscope.credential import DeepSeekCredential
from agentscope.model import DeepSeekChatModel

SYSTEM_PROMPT = (
    "你是学习陪伴应用里的聊天助手，只与用户对话：倾听、回应、鼓励。"
    "你无法操作页面或查询数据，被问到时如实说明。用中文交流。"
)

def create_chat_agent() -> Agent:
    """工厂：创建纯聊天 agent 对象（唯一职责，无会话态）。"""
    return Agent(
        name="studybuddy",
        system_prompt=SYSTEM_PROMPT,
        model=DeepSeekChatModel(
            credential=DeepSeekCredential(
                api_key=SecretStr(os.environ["DEEPSEEK_API_KEY"]),
            ),
            model=os.environ.get("DEEPSEEK_MODEL", "deepseek-flash"),
        ),
    )
