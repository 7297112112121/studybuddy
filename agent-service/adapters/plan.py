"""计划域统一接口适配器（AXY-41）：python 工具经统一接口读写计划与归属
（ADR-0038 唯一发起端；凭据为会话 cookie 活引用）。设计骨架——函数签名
与端点落点定型，实现归实现波次（plan_and_implement）。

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
"""

from adapters.next_client import InternalApiError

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


async def list_plans(cookie: str):
    """读本人计划清单（GET /api/plans）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def get_plan_entries(plan_id: str, cookie: str):
    """读指定计划线性视图载荷（GET /api/plans/{planId}/entries）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def list_unplanned_entries(cookie: str):
    """读本人无计划日程（GET /api/calendar/entries?scope=unplanned）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def create_plan(payload: dict, cookie: str):
    """创建计划（POST /api/plans）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def create_plan_entry(plan_id: str, payload: dict, cookie: str):
    """计划内新建日程（POST /api/calendar/entries，body 含 planId）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def collect_plan_entry(plan_id: str, entry_id: str, cookie: str):
    """收纳无计划日程入计划（POST /api/plans/{planId}/entries）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def rename_plan(plan_id: str, payload: dict, cookie: str):
    """重命名计划（PUT /api/plans/{planId}）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def remove_plan_entry(plan_id: str, entry_id: str, cookie: str):
    """移出日程出计划（DELETE /api/plans/{planId}/entries/{entryId}）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def delete_plan(
    plan_id: str, confirm_request_id: str | None, cookie: str
):
    """删除计划（DELETE /api/plans/{planId}?confirmRequestId=…）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")


async def request_delete_confirm(plan_id: str, user_id: str):
    """发起段：内网端点建删除确认请求（service-token 守卫）。"""
    raise NotImplementedError("TODO(AXY-41): 实现归实现波次")
