"""每任务本地授权清单与真实调用计数（AXY-53）。"""

from __future__ import annotations

from pathlib import Path

from pydantic import BaseModel, Field

OPERATORS = frozenset({"human", "ai"})
PURPOSES = frozenset({"acceptance", "ai-self-test"})


class Authorization(BaseModel):
    scenario: str
    task: str = ""
    model_config: str = ""
    allowed_models: list[str]
    upstream: str
    max_live_calls: int = Field(ge=0)
    allow_backfill: bool = False


class AuthorizationDenied(PermissionError):
    """真实调用授权校验拒绝。"""

    def __init__(self, reason: str) -> None:
        super().__init__(reason)
        self.reason = reason


def load_authorization(path: Path) -> Authorization:
    """读取授权清单（缺失抛 FileNotFoundError，格式非法抛 ValueError）。"""
    raise NotImplementedError("AXY-53 authorization.load_authorization")


def validate_live_call(
    auth: Authorization,
    *,
    scenario: str,
    model: str,
    upstream: str,
    operator: str,
    purpose: str,
    current_count: int,
    is_backfill: bool,
) -> None:
    """校验一次真实调用；不通过抛 AuthorizationDenied(reason)。

    reason 取值：SCENARIO_MISMATCH / MODEL_NOT_ALLOWED / UPSTREAM_MISMATCH /
    INVALID_OPERATOR / INVALID_PURPOSE / BACKFILL_NOT_ALLOWED / LIVE_CALL_LIMIT_EXCEEDED。
    """
    raise NotImplementedError("AXY-53 authorization.validate_live_call")


def load_live_call_count(scenario_dir: Path) -> int:
    """读取场景累计真实调用次数（缺失为 0）。"""
    raise NotImplementedError("AXY-53 authorization.load_live_call_count")


def increment_live_call_count(
    scenario_dir: Path,
    *,
    model: str,
    operator: str,
    purpose: str,
    is_backfill: bool,
) -> int:
    """记录一次真实调用并返回新的累计次数。"""
    raise NotImplementedError("AXY-53 authorization.increment_live_call_count")