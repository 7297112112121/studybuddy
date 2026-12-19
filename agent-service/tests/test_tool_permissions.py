"""注册表内部工具权限声明单测(FIX-4):全部工具须显式 ALLOW,避免交互
会话 DEFAULT 权限模式下 FunctionTool 默认 ASK 使调用停在 asking。"""

import pytest
from agentscope.permission import PermissionBehavior

from tool.registry import INTERNAL_TOOL_REGISTRY


@pytest.mark.parametrize("tool_key", sorted(INTERNAL_TOOL_REGISTRY))
async def test_registered_tool_declares_allow_permission(tool_key):
    """注册表每个内部工具工厂产物:check_permissions 返回 ALLOW。"""
    tool = INTERNAL_TOOL_REGISTRY[tool_key].factory(
        {"cookie": "c-1", "user_id": "user-1"}
    )

    decision = await tool.check_permissions({}, None)

    assert decision.behavior == PermissionBehavior.ALLOW