"""extra_agent_tools 工厂场景单测(P1–P4,场景编号对照
backend_architecture_design 流程 4《场景测试用例表》)。

桩接边界(ADR-0040):adapters 取数(fetch_tool_assembly)与框架构件
(MCPClient)为桩面,registry 为真值表;monkeypatch 逐例隔离自动还原。
P1 分臂已随骨架落地,预期绿;P2–P4 断言预留,预期红,等待工厂实现。
"""

import pytest

from adapters.next_client import InternalApiError
from tool import agent_tools
from tool.agent_tools import assemble_tools

AGENT_ID = "agent-1"
USER_ID = "user-1"
SESSION_ID = "session-1"


@pytest.fixture
def assembly(monkeypatch):
    """取数桩面:按用例注入装配清单(默认空清单,可置失败臂)。"""
    state = {"entries": [], "raised": None}

    async def fake_fetch(agent_id: str) -> list[dict]:
        if state["raised"] is not None:
            raise state["raised"]
        return state["entries"]

    monkeypatch.setattr(agent_tools, "fetch_tool_assembly", fake_fetch)
    return state


@pytest.fixture
def mcp_client(monkeypatch):
    """MCPClient 桩面:按用例注入展开结果或连接异常。"""
    state = {"entries": [], "error": None}

    class FakeMCPClient:
        def __init__(self, *_args, **_kwargs) -> None:
            self.connected = False

        async def connect(self) -> None:
            self.connected = True

        async def close(self) -> None:
            self.connected = False

        async def list_tools(self) -> list:
            if state["error"] is not None:
                raise state["error"]
            return list(state["entries"])

    monkeypatch.setattr(agent_tools, "MCPClient", FakeMCPClient)
    return state


async def test_p1_fetch_failure_yields_empty_list(assembly):
    """P1 装配清单取数失败 → 空清单 + 不抛(对话可用性优先,已落地臂)。"""
    assembly["raised"] = InternalApiError("LOAD_FAILED")

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    assert tools == []


async def test_p2_unregistered_key_skipped(assembly):
    """P2 内部工具 key 未注册 → 跳过不中断,其余工具照常装配。"""
    assembly["entries"] = [
        {"kind": "internal", "key": "not_registered"},
        {"kind": "internal", "key": "calendar_query"},
    ]

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    # 断言预留:未注册 key 跳过,注册表命中项进入清单
    assert len(tools) == 1  # 红:internal 臂未实现(NotImplementedError)


async def test_p3_mcp_connect_failure_skipped(assembly, mcp_client):
    """P3 mcp 连接/展开失败 → 跳过不中断,清单不含该工具。"""
    assembly["entries"] = [
        {
            "kind": "mcp",
            "name": "broken",
            "connectionConfig": {"transport": "stdio", "command": "docker"},
            "credentialId": None,
        },
    ]
    mcp_client["error"] = RuntimeError("connect fail")

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    # 断言预留:失败 mcp 跳过,清单为空
    assert tools == []  # 红:mcp 臂未实现(NotImplementedError)


async def test_p4_both_arms_assembled(assembly, mcp_client):
    """P4 两臂正常装配:internal 注册表工厂产出 + mcp 展开工具齐全。"""
    assembly["entries"] = [
        {"kind": "internal", "key": "calendar_query"},
        {
            "kind": "mcp",
            "name": "code-runner",
            "connectionConfig": {"transport": "stdio", "command": "docker"},
            "credentialId": None,
        },
    ]
    sentinel = object()
    mcp_client["entries"] = [sentinel]

    tools = await assemble_tools(USER_ID, AGENT_ID, SESSION_ID)

    # 断言预留:清单 = internal 工具(注册表工厂产出)+ mcp 展开工具
    assert len(tools) == 2  # 红:两臂均未实现
    assert sentinel in tools
