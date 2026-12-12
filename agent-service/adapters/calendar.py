"""日历资源半边：统一接口日历端点的路径/参数/载荷形知识与周锚契约校验。

周锚校验为本半边对齐统一接口 isValidWeekStart 的 python 复刻，入参非法
抛 ValueError（与取数失败 InternalApiError 分臂，校验失败不发网络请求）；
取数经内网 client 通用形（next_client.fetch_ok_data），本文件不发 HTTP。
"""

import re
from datetime import date
from typing import Any

from adapters.next_client import InternalApiError, fetch_ok_data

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


async def fetch_calendar_entries(week: str, cookie: str) -> list[dict[str, Any]]:
    """GET /api/calendar/entries?week=：按周锚（周一）取条目集合；入参非法
    抛 ValueError。"""
    if not is_valid_week_start(week):
        raise ValueError("week 必须为合法日期（YYYY-MM-DD）且确为周一")
    data = await fetch_ok_data("/api/calendar/entries", cookie, {"week": week})
    if not isinstance(data, list):
        raise InternalApiError("LOAD_FAILED")
    return data


async def create_calendar_entry(
    payload: dict[str, Any], cookie: str
) -> list[dict[str, Any]]:
    """POST /api/calendar/entries：创建条目（写通道骨架，实现归实现波次）。"""
    raise NotImplementedError("TODO(plan_and_implement):创建取数未实现")


async def update_calendar_entry(
    entry_id: str, payload: dict[str, Any], cookie: str
) -> list[dict[str, Any]]:
    """PUT /api/calendar/entries/{id}：更新条目（写通道骨架，实现归实现波次）。"""
    raise NotImplementedError("TODO(plan_and_implement):更新取数未实现")


async def delete_calendar_entry(
    entry_id: str, confirm_request_id: str | None, cookie: str
) -> list[dict[str, Any]]:
    """DELETE /api/calendar/entries/{id}：删除条目;AI 通道携确认请求 id
    （未经确认不删除）。骨架占位,实现归实现波次。"""
    raise NotImplementedError("TODO(plan_and_implement):删除取数未实现")


async def request_delete_confirm(
    entry_id: str, user_id: str
) -> dict[str, Any]:
    """POST /api/internal/calendar/confirm-requests：创建删除确认请求
    （service-token,userId 显式透传）。骨架占位,实现归实现波次。"""
    raise NotImplementedError("TODO(plan_and_implement):确认请求取数未实现")
