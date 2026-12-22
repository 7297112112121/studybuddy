"""观测域 python→Next 出口薄文件：经统一内网 client 与服务令牌上报快照。"""

from __future__ import annotations

from typing import Any

from adapters.next_client import SERVICE_TOKEN, ensure_ok, post_json

OBSERVABILITY_CALLS_PATH = "/api/internal/observability/calls"


async def post_model_call_snapshot(snapshot: dict[str, Any]) -> bool:
    """向 Next 内部写端点提交一条模型调用快照；失败臂抛 InternalApiError。"""
    payload = await post_json(
        OBSERVABILITY_CALLS_PATH,
        "",
        {},
        snapshot,
        {"x-service-token": SERVICE_TOKEN},
    )
    ensure_ok(payload)
    return True