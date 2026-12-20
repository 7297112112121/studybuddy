"""应用定制 Agent 时区注入单测(FIX-4):运行时状态注入时区取
AGENT_TIMEZONE(缺省 Asia/Shanghai),经 StudyBuddyAgent 传入构造。"""

import pytest
from agentscope.agent import InjectionConfig

from runtime.agent import DEFAULT_AGENT_TIMEZONE, StudyBuddyAgent


@pytest.fixture
def captured_kwargs(monkeypatch):
    """框架 Agent.__init__ 桩面:截获 StudyBuddyAgent 透传的构造入参。"""
    captured: dict = {}

    def fake_agent_init(self, *args, **kwargs) -> None:
        captured.update(kwargs)

    monkeypatch.setattr(
        "agentscope.agent.Agent.__init__",
        fake_agent_init,
    )
    return captured


@pytest.mark.parametrize(
    ("env_value", "expected_timezone"),
    [
        (None, DEFAULT_AGENT_TIMEZONE),
        ("", DEFAULT_AGENT_TIMEZONE),
        ("America/New_York", "America/New_York"),
    ],
)
def test_agent_injects_timezone_from_env(
    monkeypatch, captured_kwargs, env_value, expected_timezone
):
    """AGENT_TIMEZONE 未设/留空取缺省,设置时按设置值注入 injection_config。"""
    if env_value is None:
        monkeypatch.delenv("AGENT_TIMEZONE", raising=False)
    else:
        monkeypatch.setenv("AGENT_TIMEZONE", env_value)

    StudyBuddyAgent()

    assert captured_kwargs["injection_config"].timezone == expected_timezone


def test_agent_keeps_explicit_injection_config(captured_kwargs):
    """调用方显式传 injection_config 时不被缺省时区覆盖。"""
    explicit = InjectionConfig(timezone="Europe/London")

    StudyBuddyAgent(injection_config=explicit)

    assert captured_kwargs["injection_config"] is explicit