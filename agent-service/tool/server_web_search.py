"""联网搜索工具（联网搜索工具组成员；server_* 服务端执行形，AXY-58
骨架，实现归 plan_and_implement）。

模型在需要外部技术教程/技术文章时自主调用；工具经 DeepSeek 官方
Search API 搜索并返回标题、URL、摘要与站点信息。工具结果含来源，
模型借助外部资料作答时必须用 Markdown 链接列出转载来源；搜索失败
或无结果时告知学生未能查到外部资料并按已有知识继续作答。
"""

from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.deepseek_search import search_web


def create_web_search_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：联网搜索工具（联网搜索工具组成员；凭据经闭包注入）。"""

    async def web_search_tool(query: str) -> ToolChunk:
        """搜索外部技术教程与技术文章。

当学生的问题需要外部技术资料、最新版本信息或教程文章时使用本工具。
返回的结果含标题、链接（url）、摘要与站点信息。借助外部资料作答时，
必须在回复中用 Markdown 链接列出所引用的来源（标题 + URL）。如果工具
返回未找到或失败信息，必须明确告诉学生这次没能查到外部资料，然后按
已有知识继续回答，不要编造来源。

        Args:
            query: 搜索词，必填，1～10000 个字符，不能全为空白。
        """
        raise NotImplementedError("AXY-58 TODO: web_search_tool")

    return FunctionTool(
        web_search_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部联网搜索工具，无需确认。",
        ),
    )