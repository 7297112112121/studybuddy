"""应用定制 Agent：运行时状态注入时区与 Next 侧调度口径对齐。

框架 Agent 默认 InjectionConfig.timezone='UTC'，模型据此把「明天」算成
UTC 日期；本模块按 AGENT_TIMEZONE（缺省 Asia/Shanghai）注入时区，
经 app.py 的 create_app(custom_agent_cls=...) 装配。
"""

import os

from agentscope.agent import Agent, InjectionConfig

DEFAULT_AGENT_TIMEZONE = "Asia/Shanghai"


class StudyBuddyAgent(Agent):
    """按 AGENT_TIMEZONE 注入运行时状态时区的 Agent。"""

    def __init__(self, *args, **kwargs) -> None:
        kwargs.setdefault(
            "injection_config",
            InjectionConfig(
                timezone=os.environ.get("AGENT_TIMEZONE")
                or DEFAULT_AGENT_TIMEZONE,
            ),
        )
        super().__init__(*args, **kwargs)