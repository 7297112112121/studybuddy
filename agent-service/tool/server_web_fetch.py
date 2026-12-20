"""技术文章读取工具（联网搜索工具组成员；server_* 服务端执行形，
AXY-58）。

模型在搜索得到相关技术文章链接后自主调用；工具经 DeepSeek 官方
Fetch API 抓取单个网页并返回标题与 Markdown 正文。工具结果含来源，
模型借助外部资料作答时必须用 Markdown 链接列出转载来源；读取失败
时告知学生未能查到外部资料并按已有知识继续作答。
"""

import json
import logging
from urllib.parse import urlsplit

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.deepseek_search import DeepSeekSearchError, fetch_page

logger = logging.getLogger(__name__)

URL_MAX_LENGTH = 8192
FAILURE_TEXT = "未能查到外部资料，请按已有知识继续回答。"


def create_web_fetch_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：技术文章读取工具（联网搜索工具组成员；凭据经闭包注入）。"""

    async def web_fetch_tool(url: str) -> ToolChunk:
        """读取指定技术文章的网页正文。

当搜索结果中出现需要深读的技术教程或文章时使用本工具。返回网页
标题与 Markdown 正文。借助外部资料作答时，必须在回复中用 Markdown
链接列出所引用的来源（标题 + URL）。如果工具返回未找到或失败信息，
必须明确告诉学生这次没能查到外部资料，然后按已有知识继续回答，
不要编造来源。

        Args:
            url: 要读取的网页地址，必填，须为含 host 的 http/https URL，
                长度不超过 8192，不能携带用户名或密码。
        """
        if not _is_valid_url(url):
            return _failure_chunk()
        api_key = credential.get("tool_api_key", "")
        if api_key == "":
            return _failure_chunk()
        try:
            page = await fetch_page(url, api_key)
        except DeepSeekSearchError as error:
            _log(
                "error",
                "技术文章读取失败",
                credential,
                code=error.code,
                content_length=0,
            )
            return _failure_chunk()
        except Exception:
            _log(
                "error",
                "技术文章读取异常",
                credential,
                code="UNEXPECTED",
                content_length=0,
            )
            return _failure_chunk()
        _log(
            "info",
            "技术文章读取完成",
            credential,
            code="OK",
            content_length=len(page["content"]),
        )
        return ToolChunk(
            content=[
                TextBlock(text=json.dumps(page, ensure_ascii=False))
            ],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        web_fetch_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部联网搜索工具，无需确认。",
        ),
    )


def _is_valid_url(url: str) -> bool:
    if url == "" or len(url) > URL_MAX_LENGTH:
        return False
    try:
        parsed = urlsplit(url)
    except ValueError:
        return False
    if parsed.scheme not in ("http", "https"):
        return False
    if parsed.hostname is None:
        return False
    return parsed.username is None and parsed.password is None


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
    content_length: int,
) -> None:
    logger.log(
        logging.ERROR if level == "error" else logging.INFO,
        "%s user_id=%s agent_id=%s session_id=%s code=%s content_length=%s",
        message,
        credential.get("user_id", ""),
        credential.get("agent_id", ""),
        credential.get("session_id", ""),
        code,
        content_length,
    )