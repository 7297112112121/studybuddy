"""服务端查询工具：读取管理员配置的职位清单（不含用户级角色）"""

import json

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.next_client import InternalApiError
from adapters.positions import fetch_positions


def create_position_list_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建职位清单读取工具（只读放行，无入参；载荷形断言不过按
    LOAD_FAILED 归一，由闭包分臂为工具错误回执）。"""

    async def get_positions() -> ToolChunk:
        """读取管理员配置的职位清单，供介绍与引导创建消费。

        返回 JSON 数组，每项含 id、name、basePrompt；清单为空时如实告知
        当前没有可创建的职位，不引导、不假装正常。
        """
        try:
            positions = await fetch_positions()
        except InternalApiError as error:
            return ToolChunk(
                content=[TextBlock(text=f"职位清单读取失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        return ToolChunk(
            content=[TextBlock(text=json.dumps(positions, ensure_ascii=False))],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        get_positions,
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读职位清单，无需确认。",
        ),
    )
