"""
服务端日历工具：查询与写（创建/修改/删除两段式）
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from calendar_events import (
    CALENDAR_CHANGED_EVENT,
    CALENDAR_DELETE_CONFIRM_EVENT,
)

from adapters.calendar import (
    create_calendar_entry,
    delete_calendar_entry,
    fetch_calendar_entries,
    request_delete_confirm,
    update_calendar_entry,
)
from adapters.next_client import InternalApiError

logger = logging.getLogger(__name__)


def create_calendar_query_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建日历查询工具（凭据经会话闭包注入，只读放行，入参 schema
    对齐统一接口周锚契约；内嵌闭包使 schema 仅含 week）。"""

    async def get_calendar_entries(week: str) -> ToolChunk:
        """查询用户指定周（周一为锚）的日历条目列表。

        Args:
            week: 该周周一的日期，格式 "YYYY-MM-DD"。
        """
        try:
            entries = await fetch_calendar_entries(week, credential.get("cookie", ""))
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


def create_calendar_create_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：创建日历条目工具（日程CRUD工具组成员；经统一接口写并回执
    变更摘要）。"""

    async def create_calendar_entry_tool(
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """为用户创建一条日历条目;字段口径与页面表单一致(标题必填、
        时间可空,起止为完整日期时间可跨日)。

        Args:
            date: 条目所属日期,格式 "YYYY-MM-DD";带时间条目以开始日期为准。
            title: 事项标题(必填,不超过 50 字)。
            startTime: 开始时间 "YYYY-MM-DDTHH:MM",可空;与 endTime 同空或同非空。
            endTime: 结束时间 "YYYY-MM-DDTHH:MM",可空且须晚于开始时间。
        """
        try:
            entries = await create_calendar_entry(
                {
                    "date": date,
                    "title": title,
                    "content": None,
                    "startTime": startTime,
                    "endTime": endTime,
                },
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日历创建失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日历创建失败 user_id=%s code=%s title=%s",
                credential.get("user_id", ""),
                error.code,
                title,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历创建失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        entry_id = ""
        if entries and isinstance(entries[0], dict):
            entry_id = str(entries[0].get("id", ""))
        if not entry_id:
            return ToolChunk(
                content=[TextBlock(text="日历创建失败：LOAD_FAILED")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日历条目已创建 entryId=%s user_id=%s session_id=%s date=%s",
            entry_id,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            date,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "created", "entryId": entry_id},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由日历事件桥中间件发布(会话事件流)
            metadata={
                CALENDAR_CHANGED_EVENT: {
                    "action": "created",
                    "entryId": entry_id,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        create_calendar_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部日程创建工具，无需确认。",
        ),
    )


def create_calendar_update_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：修改日历条目工具(日程CRUD工具组成员；定位歧义时 AI 先调
    查询再携 entryId 修改)。"""

    async def update_calendar_entry_tool(
        entryId: str,
        date: str,
        title: str,
        startTime: str | None = None,
        endTime: str | None = None,
    ) -> ToolChunk:
        """更新用户指定的一条日历条目;字段口径与创建一致(起止为完整
        日期时间可跨日)。

        Args:
            entryId: 目标条目 id(必要时先经 calendar_query 定位)。
            date: 条目所属日期,格式 "YYYY-MM-DD";带时间条目以开始日期为准。
            title: 事项标题(必填,不超过 50 字)。
            startTime: 开始时间 "YYYY-MM-DDTHH:MM",可空;与 endTime 同空或同非空。
            endTime: 结束时间 "YYYY-MM-DDTHH:MM",可空且须晚于开始时间。
        """
        try:
            await update_calendar_entry(
                entryId,
                {
                    "date": date,
                    "title": title,
                    "content": None,
                    "startTime": startTime,
                    "endTime": endTime,
                },
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日历修改失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日历修改失败 entryId=%s user_id=%s code=%s",
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历修改失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日历条目已更新 entryId=%s user_id=%s session_id=%s",
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "updated", "entryId": entryId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由日历事件桥中间件发布(会话事件流)
            metadata={
                CALENDAR_CHANGED_EVENT: {
                    "action": "updated",
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        update_calendar_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部日程修改工具，无需确认。",
        ),
    )


def create_calendar_delete_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：删除日历条目工具(日程CRUD工具组成员；两段式:发起段建确认
    请求,执行段携确认 id 删除,永不裸删)。"""

    async def delete_calendar_entry_tool(
        entryId: str,
        confirmRequestId: str | None = None,
    ) -> ToolChunk:
        """删除用户指定的日历条目;删除前必须经用户确认。

        Args:
            entryId: 目标条目 id。
            confirmRequestId: 确认请求 id(发起段返回;未经用户确认不得携带
                执行段语义)。
        """
        if not confirmRequestId:
            # 发起段：建确认请求等待用户确认,不调删除端点（BR-3 永不裸删）。
            try:
                receipt = await request_delete_confirm(
                    entryId, credential.get("user_id", "")
                )
            except ValueError:
                return ToolChunk(
                    content=[TextBlock(text="日历删除失败：入参非法。")],
                    state=ToolResultState.ERROR,
                    is_last=True,
                )
            except InternalApiError as error:
                logger.error(
                    "删除确认请求创建失败 entryId=%s user_id=%s code=%s",
                    entryId,
                    credential.get("user_id", ""),
                    error.code,
                )
                return ToolChunk(
                    content=[TextBlock(text=f"日历删除失败：{error.code}")],
                    state=ToolResultState.ERROR,
                    is_last=True,
                )
            if isinstance(receipt, list):
                receipt = receipt[0] if receipt else {}
            request_id = str(receipt.get("requestId", ""))
            title = str(receipt.get("title", ""))
            logger.info(
                "删除确认请求已创建 requestId=%s entryId=%s user_id=%s",
                request_id,
                entryId,
                credential.get("user_id", ""),
            )
            return ToolChunk(
                content=[
                    TextBlock(
                        text=(
                            f"删除确认请求已创建（requestId：{request_id}），"
                            "等待用户确认；用户确认后请携 confirmRequestId "
                            "再次调用以执行删除。"
                        )
                    ),
                ],
                # 确认卡片载荷经 metadata 交由日历事件桥中间件发布
                metadata={
                    CALENDAR_DELETE_CONFIRM_EVENT: {
                        "requestId": request_id,
                        "entryId": entryId,
                        "title": title,
                    },
                },
                state=ToolResultState.RUNNING,
                is_last=True,
            )
        # 执行段：携确认请求 id 调删除端点。
        try:
            await delete_calendar_entry(
                entryId, confirmRequestId, credential.get("cookie", "")
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="日历删除失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "日历删除失败 entryId=%s user_id=%s code=%s",
                entryId,
                credential.get("user_id", ""),
                error.code,
            )
            return ToolChunk(
                content=[TextBlock(text=f"日历删除失败：{error.code}")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        logger.info(
            "日历条目已删除 entryId=%s user_id=%s session_id=%s",
            entryId,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "deleted", "entryId": entryId},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由日历事件桥中间件发布(会话事件流)
            metadata={
                CALENDAR_CHANGED_EVENT: {
                    "action": "deleted",
                    "entryId": entryId,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        delete_calendar_entry_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部日程删除工具：删除确认由工具两段式流程守护，无需额外确认。",
        ),
    )
