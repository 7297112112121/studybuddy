"""课堂代码资源半边：统一接口课堂代码端点的路径/参数/载荷形知识（AXY-39）。

端点落点（与 src/config/routes.ts 词汇对齐）：
- list_classroom_codes   GET    /api/classroom/codes（列表视图含上次打开指针）
- get_classroom_code     GET    /api/classroom/codes/{codeId}
- create_classroom_code  POST   /api/classroom/codes（仅名称，BR-12 同口径）
- save_classroom_code    PUT    /api/classroom/codes/{codeId}（内容+语言覆盖）
- rename_classroom_code  PUT    /api/classroom/codes/{codeId}/name（AI 通道，D-09）
- delete_classroom_code  DELETE /api/classroom/codes/{codeId}

形态对齐 adapters/plan.py（资源半边只认 next_client 通用形，本文件
不发 HTTP）；入参非法抛 ValueError（与取数失败 InternalApiError 分臂）。
"""

from typing import Any

from adapters.next_client import (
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


async def delete_classroom_code(code_id: str, cookie: str):
    """删除指定份（DELETE /api/classroom/codes/{codeId}）；成功无载荷
    （data 为 null）。确认证据由 agent-service 删除工具在调用本函数前
    校验。"""
    return _ok_data(
        await delete_json(f"/api/classroom/codes/{code_id}", cookie, {})
    )
