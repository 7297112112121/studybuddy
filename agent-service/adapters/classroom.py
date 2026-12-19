"""课堂代码资源半边：统一接口课堂代码端点的路径/参数/载荷形知识（AXY-39）。

端点落点（与 src/config/routes.ts 词汇对齐）：
- list_classroom_codes   GET    /api/classroom/codes（列表视图含上次打开指针）
- get_classroom_code     GET    /api/classroom/codes/{codeId}
- create_classroom_code  POST   /api/classroom/codes（仅名称，BR-12 同口径）
- save_classroom_code    PUT    /api/classroom/codes/{codeId}（内容+语言覆盖）
- rename_classroom_code  PUT    /api/classroom/codes/{codeId}/name（AI 通道，D-09）
- delete_classroom_code  DELETE /api/classroom/codes/{codeId}?confirmRequestId=…（必填，INV-C）
- request_delete_confirm POST   /api/internal/classroom/confirm-requests（service-token）

形态对齐 adapters/plan.py（资源半边只认 next_client 通用形，本文件
不发 HTTP）；入参非法抛 ValueError（与取数失败 InternalApiError 分臂）。
"""

from typing import Any

from adapters.next_client import (
    SERVICE_TOKEN,
    InternalApiError,
    _ok_data,
    delete_json,
    ensure_ok,
    fetch_ok_data,
    post_json,
    put_json,
)

__all__ = [
    "InternalApiError",
    "list_classroom_codes",
    "get_classroom_code",
    "create_classroom_code",
    "save_classroom_code",
    "rename_classroom_code",
    "delete_classroom_code",
    "request_delete_confirm",
]


async def list_classroom_codes(cookie: str):
    """读本人课堂代码列表（GET /api/classroom/codes，视图含 items 与
    上次打开指针）。"""
    data = await fetch_ok_data("/api/classroom/codes", cookie, {})
    if not isinstance(data, dict) or "items" not in data:
        raise InternalApiError("LOAD_FAILED")
    return data


async def get_classroom_code(code_id: str, cookie: str):
    """读指定份代码（GET /api/classroom/codes/{codeId}，载荷含内容）。"""
    return await fetch_ok_data(f"/api/classroom/codes/{code_id}", cookie, {})


async def create_classroom_code(payload: dict, cookie: str):
    """创建课堂代码（POST /api/classroom/codes，仅名称——BR-12）。"""
    return _ok_data(
        await post_json("/api/classroom/codes", cookie, {}, payload)
    )


async def save_classroom_code(
    code_id: str, payload: dict, cookie: str
) -> None:
    """覆盖保存指定份（PUT /api/classroom/codes/{codeId}，内容+语言原子
    覆盖，与页面保存同一校验真源）；成功无载荷。"""
    ensure_ok(
        await put_json(f"/api/classroom/codes/{code_id}", cookie, {}, payload)
    )


async def rename_classroom_code(code_id: str, payload: dict, cookie: str):
    """重命名指定份（PUT /api/classroom/codes/{codeId}/name，AI 通道
    D-09；名称规则复用同一校验真源）。"""
    return _ok_data(
        await put_json(
            f"/api/classroom/codes/{code_id}/name", cookie, {}, payload
        )
    )


async def delete_classroom_code(
    code_id: str, confirm_request_id: str | None, cookie: str
):
    """删除指定份（DELETE /api/classroom/codes/{codeId}?confirmRequestId=…）；
    AI 执行段必须携确认请求 id（BR-5 未经确认不删除；课堂页面无删除
    通道，确认 id 缺失抛 ValueError）。"""
    if not confirm_request_id:
        raise ValueError("删除须携确认请求 id（BR-5 未经确认不删除）")
    return _ok_data(
        await delete_json(
            f"/api/classroom/codes/{code_id}",
            cookie,
            {"confirmRequestId": confirm_request_id},
        )
    )


async def request_delete_confirm(code_id: str, user_id: str):
    """发起段：内网端点建删除确认请求（service-token 守卫,userId 显式
    透传），成功回执含 requestId 与卡片展示名称 codeName。"""
    data = _ok_data(
        await post_json(
            "/api/internal/classroom/confirm-requests",
            "",
            {},
            {"codeId": code_id, "userId": user_id},
            {"x-service-token": SERVICE_TOKEN},
        )
    )
    if not isinstance(data, dict) or "requestId" not in data:
        raise InternalApiError("LOAD_FAILED")
    return data
