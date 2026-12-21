"""框架内置工具策略：关闭工作空间自带的 PowerShell 工具（Web 端无确认
通道，不向模型暴露其 schema）。"""

from typing import Any, AsyncGenerator, Callable

from agentscope.middleware import MiddlewareBase

DISABLED_BUILTIN_TOOLS = ("PowerShell",)


class BuiltinToolPolicyMiddleware(MiddlewareBase):
    """回复开始前从 agent toolkit 移除禁用的框架内置工具。"""

    async def on_reply(
        self,
        agent: Any,
        input_kwargs: dict,
        next_handler: Callable[..., AsyncGenerator],
    ) -> AsyncGenerator:
        await agent.toolkit.remove_tool(list(DISABLED_BUILTIN_TOOLS))
        async for item in next_handler(**input_kwargs):
            yield item