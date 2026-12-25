"""每任务本地授权清单与真实调用计数（AXY-53）。"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from pydantic import BaseModel, Field

from recording import COUNTER_FILENAME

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
    target = Path(path)
    if not target.exists():
        raise FileNotFoundError(f"authorization file not found: {target}")
    raw = target.read_text(encoding="utf-8")
    return Authorization.model_validate_json(raw)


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
    """校验一次真实调用；不通过抛 AuthorizationDenied(reason)。"""
    if scenario != auth.scenario:
        raise AuthorizationDenied("SCENARIO_MISMATCH")
    if operator not in OPERATORS:
        raise AuthorizationDenied("INVALID_OPERATOR")
    if purpose not in PURPOSES:
        raise AuthorizationDenied("INVALID_PURPOSE")
    if upstream != auth.upstream:
        raise AuthorizationDenied("UPSTREAM_MISMATCH")
    if model not in auth.allowed_models:
        raise AuthorizationDenied("MODEL_NOT_ALLOWED")
    if is_backfill and not auth.allow_backfill:
        raise AuthorizationDenied("BACKFILL_NOT_ALLOWED")
    if current_count >= auth.max_live_calls:
        raise AuthorizationDenied("LIVE_CALL_LIMIT_EXCEEDED")


def _counter_path(scenario_dir: Path) -> Path:
    return Path(scenario_dir) / COUNTER_FILENAME


def _read_counter(scenario_dir: Path) -> dict:
    target = _counter_path(scenario_dir)
    if not target.exists():
        return {"count": 0, "calls": []}
    data = json.loads(target.read_text(encoding="utf-8"))
    return {
        "count": int(data.get("count", 0)),
        "calls": list(data.get("calls", [])),
    }


def load_live_call_count(scenario_dir: Path) -> int:
    return int(_read_counter(scenario_dir)["count"])


def increment_live_call_count(
    scenario_dir: Path,
    *,
    model: str,
    operator: str,
    purpose: str,
    is_backfill: bool,
) -> int:
    data = _read_counter(scenario_dir)
    data["calls"].append(
        {
            "model": model,
            "operator": operator,
            "purpose": purpose,
            "is_backfill": is_backfill,
            "ts": datetime.now(timezone.utc).isoformat(),
        }
    )
    data["count"] = int(data["count"]) + 1
    target = _counter_path(scenario_dir)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return data["count"]