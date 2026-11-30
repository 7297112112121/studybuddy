"""服务端查询工具：按周锚查询用户日历条目（FunctionTool，只读免确认）。

week 入参在工具半边先校验（python 半边对齐统一接口 isValidWeekStart），
取数经 adapters 内网 client 走 Next 统一接口（工具不发 HTTP）；会话凭据
经会话闭包注入，每请求刷新（见试点轨会话令牌透传裁决）。
"""

import json
import re
from datetime import date
from typing import Any

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.calendar import fetch_calendar_entries
from adapters.next_client import InternalApiError

_WEEK_FORMAT_RE = re.compile(r"\d{4}-\d{2}-\d{2}")


def is_valid_week_start(value: str) -> bool:
    """python 半边对齐统一接口 isValidWeekStart：合法 "YYYY-MM-DD" 且确为周一。

    正则先行：date.fromisoformat 在 3.11+ 接受紧凑形（YYYYMMDD）等变体，须收紧。"""
    if not _WEEK_FORMAT_RE.fullmatch(value):
        return False
    try:
        parsed = date.fromisoformat(value)
    except ValueError:
        return False
    return parsed.weekday() == 0  # 周一为 0


async def fetch_week_entries(week: str, cookie: str) -> list[dict[str, Any]]:
    """校验周锚并经 adapters 取数：入参非法抛 ValueError（与契约失败分臂）。"""
    if not is_valid_week_start(week):
        raise ValueError("week 必须为合法日期（YYYY-MM-DD）且确为周一")
    return await fetch_calendar_entries(week, cookie)


def create_calendar_query_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建日历查询工具（凭据经会话闭包注入，只读放行，入参 schema
    对齐统一接口周锚契约；内嵌闭包使 schema 仅含 week）。"""

    async def get_calendar_entries(week: str) -> ToolChunk:
        """查询用户指定周（周一为锚）的日历条目列表。

        Args:
            week: 该周周一的日期，格式 "YYYY-MM-DD"。
        """
        try:
            entries = await fetch_week_entries(week, credential.get("cookie", ""))
        except ValueError:
            return ToolChunk(
                content=[
                    TextBlock(text="week 必须为合法日期（YYYY-MM-DD）且确为周一。"),
                ],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            return ToolChunk(
                content=[TextBlock(text=f"日历查询失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        return ToolChunk(
            content=[TextBlock(text=json.dumps(entries, ensure_ascii=False))],
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        get_calendar_entries,
        is_read_only=True,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="只读日历查询，无需确认。",
        ),
    )
