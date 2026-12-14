"""计划资源半边：统一接口计划端点的路径/参数/载荷形知识（AXY-41）。

端点落点（与 src/config/routes.ts 词汇对齐）：
- list_plans            GET  /api/plans
- get_plan_entries      GET  /api/plans/{planId}/entries
- list_unplanned_entries GET /api/calendar/entries?scope=unplanned
- create_plan           POST /api/plans
- create_plan_entry     POST /api/calendar/entries（body 含 planId）
- collect_plan_entry    POST /api/plans/{planId}/entries
- rename_plan           PUT  /api/plans/{planId}
- remove_plan_entry     DELETE /api/plans/{planId}/entries/{entryId}
- delete_plan           DELETE /api/plans/{planId}?confirmRequestId=…
- request_delete_confirm POST /api/internal/plan/confirm-requests（service-token）

形态对齐 adapters/calendar.py（资源半边只认 next_client 通用形，本文件
不发 HTTP）；入参非法抛 ValueError（与取数失败 InternalApiError 分臂）。
"""

from typing import Any

from adapters.next_client import (
    SERVICE_TOKEN,
    InternalApiError,
    _ok_data,
    delete_json,
    fetch_ok_data,
    post_json,
    put_json,
)

__all__ = [
    "InternalApiError",
    "list_plans",
    "get_plan_entries",
    "list_unplanned_entries",
    "create_plan",
    "create_plan_entry",
    "collect_plan_entry",
    "rename_plan",
    "remove_plan_entry",
    "delete_plan",
    "request_delete_confirm",
]


def _view_list(data: Any) -> list[dict[str, Any]]:
    """写端点 data 形断言：统一接口视图集合为数组；裁定补读回若为
    含 id 的单对象则归一为单元素列表；其余形状归一 LOAD_FAILED。"""
    if isinstance(data, list):
        return data
    if isinstance(data, dict) and "id" in data:
        return [data]
    raise InternalApiError("LOAD_FAILED")


async def list_plans(cookie: str):
    """读本人计划清单（GET /api/plans）。"""
    data = await fetch_ok_data("/api/plans", cookie, {})
    if not isinstance(data, list):
        raise InternalApiError("LOAD_FAILED")
    return data


async def get_plan_entries(plan_id: str, cookie: str):
    """读指定计划线性视图载荷（GET /api/plans/{planId}/entries）。"""
    return await fetch_ok_data(f"/api/plans/{plan_id}/entries", cookie, {})


async def list_unplanned_entries(cookie: str):
    """读本人无计划日程（GET /api/calendar/entries?scope=unplanned）。"""
    data = await fetch_ok_data(
        "/api/calendar/entries", cookie, {"scope": "unplanned"}
    )
    if not isinstance(data, list):
        raise InternalApiError("LOAD_FAILED")
    return data


async def create_plan(payload: dict, cookie: str):
    """创建计划（POST /api/plans）。"""
    data = _ok_data(await post_json("/api/plans", cookie, {}, payload))
    return _view_list(data)


async def create_plan_entry(plan_id: str, payload: dict, cookie: str):
    """计划内新建日程（POST /api/calendar/entries，body 含 planId）。"""
    data = _ok_data(
        await post_json(
            "/api/calendar/entries", cookie, {}, {"planId": plan_id, **payload}
        )
    )
    return _view_list(data)


async def collect_plan_entry(plan_id: str, entry_id: str, cookie: str):
    """收纳无计划日程入计划（POST /api/plans/{planId}/entries）。"""
    data = _ok_data(
        await post_json(
            f"/api/plans/{plan_id}/entries",
            cookie,
            {},
            {"entryId": entry_id},
        )
    )
    return _view_list(data)


async def rename_plan(plan_id: str, payload: dict, cookie: str):
    """重命名计划（PUT /api/plans/{planId}）。"""
    data = _ok_data(
        await put_json(f"/api/plans/{plan_id}", cookie, {}, payload)
    )
    return _view_list(data)


async def remove_plan_entry(plan_id: str, entry_id: str, cookie: str):
    """移出日程出计划（DELETE /api/plans/{planId}/entries/{entryId}）。"""
    data = _ok_data(
        await delete_json(f"/api/plans/{plan_id}/entries/{entry_id}", cookie, {})
    )
    return _view_list(data)


async def delete_plan(
    plan_id: str, confirm_request_id: str | None, cookie: str
):
    """删除计划（DELETE /api/plans/{planId}?confirmRequestId=…）；AI 通道
    携确认请求 id（未经确认不删除，BR-5），确认 id 缺失抛 ValueError。"""
    if not confirm_request_id:
        raise ValueError("删除须携确认请求 id（BR-5 未经确认不删除）")
    return _ok_data(
        await delete_json(
            f"/api/plans/{plan_id}",
            cookie,
            {"confirmRequestId": confirm_request_id},
        )
    )


async def request_delete_confirm(plan_id: str, user_id: str):
    """发起段：内网端点建删除确认请求（service-token 守卫,userId 显式
    透传），成功回执含 requestId。"""
    data = _ok_data(
        await post_json(
            "/api/internal/plan/confirm-requests",
            "",
            {},
            {"planId": plan_id, "userId": user_id},
            {"x-service-token": SERVICE_TOKEN},
        )
    )
    if not isinstance(data, dict) or "requestId" not in data:
        raise InternalApiError("LOAD_FAILED")
    return data
