"""应用定制 Agent：运行时状态注入时区与 Next 侧调度口径对齐，并固定
Web 端权限模式为 dont_ask（端上无确认 UI）。

框架 Agent 默认 InjectionConfig.timezone='UTC'，模型据此把「明天」算成
UTC 日期；本模块按 AGENT_TIMEZONE（缺省 Asia/Shanghai）注入时区，
经 app.py 的 create_app(custom_agent_cls=...) 装配。
"""

import os

from agentscope.agent import Agent, InjectionConfig
from agentscope.permission import PermissionMode
from agentscope.state import AgentState

DEFAULT_AGENT_TIMEZONE = "Asia/Shanghai"


class StudyBuddyAgent(Agent):
    """按 AGENT_TIMEZONE 注入时区且以 dont_ask 口径执行权限检查的 Agent。"""

    def __init__(self, *args, **kwargs) -> None:
        kwargs.setdefault(
            "injection_config",
            InjectionConfig(
                timezone=os.environ.get("AGENT_TIMEZONE")
                or DEFAULT_AGENT_TIMEZONE,
            ),
        )
        state = kwargs.get("state")
        if state is None:
            state = AgentState()
            kwargs["state"] = state
        # Web 端无用户确认通道：ASK 一律按框架 dont_ask 口径转 DENY，
        # 避免内置工具调用停在 REQUIRE_USER_CONFIRM 阻塞回合
        state.permission_context.mode = PermissionMode.DONT_ASK
        super().__init__(*args, **kwargs)