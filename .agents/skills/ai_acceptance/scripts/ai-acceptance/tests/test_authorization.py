"""AXY-53 授权清单与真实调用计数单元测试。"""

from __future__ import annotations

from pathlib import Path

import pytest

from authorization import (
    Authorization,
    AuthorizationDenied,
    increment_live_call_count,
    load_authorization,
    load_live_call_count,
    validate_live_call,
)
from conftest import write_auth


def _auth(**overrides) -> Authorization:
    data = {
        "scenario": "demo",
        "task": "AXY-53",
        "model_config": "验收用模型配置",
        "allowed_models": ["qwen-plus"],
        "upstream": "https://upstream.test",
        "max_live_calls": 2,
        "allow_backfill": False,
    }
    data.update(overrides)
    return Authorization.model_validate(data)


def test_load_authorization_reads_file(scenario_dir: Path) -> None:
    path = write_auth(scenario_dir)

    auth = load_authorization(path)

    assert auth.scenario == "demo"
    assert auth.allowed_models == ["qwen-plus"]
    assert auth.max_live_calls == 5


def test_load_authorization_rejects_malformed_file(tmp_path: Path) -> None:
    path = tmp_path / "authorization.json"
    path.write_text("{not-json", encoding="utf-8")

    with pytest.raises(ValueError):
        load_authorization(path)


def test_validate_live_call_allows_authorized_model() -> None:
    validate_live_call(
        _auth(),
        scenario="demo",
        model="qwen-plus",
        upstream="https://upstream.test",
        operator="human",
        purpose="acceptance",
        current_count=0,
        is_backfill=False,
    )


def test_validate_live_call_rejects_model_not_allowed() -> None:
    with pytest.raises(AuthorizationDenied) as exc:
        validate_live_call(
            _auth(),
            scenario="demo",
            model="other-model",
            upstream="https://upstream.test",
            operator="human",
            purpose="acceptance",
            current_count=0,
            is_backfill=False,
        )

    assert exc.value.reason == "MODEL_NOT_ALLOWED"


def test_validate_live_call_rejects_backfill_when_not_allowed() -> None:
    with pytest.raises(AuthorizationDenied) as exc:
        validate_live_call(
            _auth(),
            scenario="demo",
            model="qwen-plus",
            upstream="https://upstream.test",
            operator="ai",
            purpose="ai-self-test",
            current_count=0,
            is_backfill=True,
        )

    assert exc.value.reason == "BACKFILL_NOT_ALLOWED"


def test_validate_live_call_rejects_over_limit() -> None:
    with pytest.raises(AuthorizationDenied) as exc:
        validate_live_call(
            _auth(max_live_calls=1),
            scenario="demo",
            model="qwen-plus",
            upstream="https://upstream.test",
            operator="human",
            purpose="acceptance",
            current_count=1,
            is_backfill=False,
        )

    assert exc.value.reason == "LIVE_CALL_LIMIT_EXCEEDED"


def test_validate_live_call_rejects_bad_operator_and_purpose() -> None:
    with pytest.raises(AuthorizationDenied) as operator_exc:
        validate_live_call(
            _auth(),
            scenario="demo",
            model="qwen-plus",
            upstream="https://upstream.test",
            operator="robot",
            purpose="acceptance",
            current_count=0,
            is_backfill=False,
        )
    assert operator_exc.value.reason == "INVALID_OPERATOR"

    with pytest.raises(AuthorizationDenied) as purpose_exc:
        validate_live_call(
            _auth(),
            scenario="demo",
            model="qwen-plus",
            upstream="https://upstream.test",
            operator="human",
            purpose="",
            current_count=0,
            is_backfill=False,
        )
    assert purpose_exc.value.reason == "INVALID_PURPOSE"


def test_live_call_count_persists_and_increments(scenario_dir: Path) -> None:
    assert load_live_call_count(scenario_dir) == 0

    first = increment_live_call_count(
        scenario_dir,
        model="qwen-plus",
        operator="human",
        purpose="acceptance",
        is_backfill=False,
    )
    second = increment_live_call_count(
        scenario_dir,
        model="qwen-plus",
        operator="ai",
        purpose="ai-self-test",
        is_backfill=True,
    )

    assert first == 1
    assert second == 2
    assert load_live_call_count(scenario_dir) == 2