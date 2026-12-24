"""联网搜索工具（联网搜索工具组成员；server_* 服务端执行形，AXY-58）。

模型在需要外部技术教程/技术文章时自主调用；工具经 DeepSeek 官方
Search API 搜索并返回标题、URL、摘要与站点信息。工具结果含来源，
模型借助外部资料作答时必须用 Markdown 链接列出转载来源；搜索失败
或无结果时告知学生未能查到外部资料并按已有知识继续作答。
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.deepseek_search import DeepSeekSearchError, search_web

logger = logging.getLogger(__name__)

QUERY_MAX_LENGTH = 10000
FAILURE_TEXT = "未能查到外部资料，请按已有知识继续回答。"
EMPTY_TEXT = "未找到相关外部资料。"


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
        if query.strip() == "" or len(query) > QUERY_MAX_LENGTH:
            return _failure_chunk()
        api_key = credential.get("tool_api_key", "")
        if api_key == "":
            return _failure_chunk()
        try:
            results = await search_web(query, api_key)
        except DeepSeekSearchError as error:
            _log(
                "error",
                "联网搜索失败",
                credential,
                code=error.code,
                result_count=0,
            )
            return _failure_chunk()
        except Exception:
            _log(
                "error",
                "联网搜索异常",
                credential,
                code="UNEXPECTED",
                result_count=0,
            )
            return _failure_chunk()
        if not results:
            _log(
                "info",
                "联网搜索无结果",
                credential,
                code="EMPTY",
                result_count=0,
            )
            return ToolChunk(
                content=[TextBlock(text=EMPTY_TEXT)],
                state=ToolResultState.RUNNING,
                is_last=True,
            )
        _log(
            "info",
            "联网搜索完成",
            credential,
            code="OK",
            result_count=len(results),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"results": results}, ensure_ascii=False
                    )
                )
            ],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        web_search_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部联网搜索工具，无需确认。",
        ),
    )


def _failure_chunk() -> ToolChunk:
    return ToolChunk(
        content=[TextBlock(text=FAILURE_TEXT)],
        state=ToolResultState.ERROR,
        is_last=True,
    )


def _log(
    level: str,
    message: str,
    credential: dict[str, str],
    *,
    code: str,
    result_count: int,
) -> None:
    logger.log(
        logging.ERROR if level == "error" else logging.INFO,
        "%s user_id=%s agent_id=%s session_id=%s code=%s result_count=%s",
        message,
        credential.get("user_id", ""),
        credential.get("agent_id", ""),
        credential.get("session_id", ""),
        code,
        result_count,
    )