"""题库资源半边：统一接口题库端点的路径/参数/载荷形知识。

端点落点（与 src/config/routes.ts 词汇对齐）：
- create_questions POST /api/bank/questions

形态对齐 adapters/plan.py（资源半边只认 next_client 通用形，本文件
不发 HTTP）；入参非法抛 ValueError（与取数失败 InternalApiError 分臂）。
"""

from typing import Any

from adapters.next_client import (
    InternalApiError,
    _ok_data,
    post_json,
)

__all__ = ["InternalApiError", "create_questions"]


async def create_questions(payload: dict, cookie: str) -> dict[str, Any]:
    """整批入库 AI 出题（POST /api/bank/questions）；端点单事务整批
    落库，校验失败归输入无效（INVALID_INPUT）且整批零落库，成功载荷
    形为 {"insertedCount": n}。"""
    if not isinstance(payload, dict) or not payload:
        raise ValueError("quiz payload must be a non-empty dict")
    data = _ok_data(await post_json("/api/bank/questions", cookie, {}, payload))
    if not isinstance(data, dict) or not isinstance(
        data.get("insertedCount"), int
    ):
        raise InternalApiError("LOAD_FAILED")
    return data
