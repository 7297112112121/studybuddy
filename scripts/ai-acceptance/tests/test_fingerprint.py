"""AXY-53 请求指纹、脱敏与差异摘要单元测试。"""

from __future__ import annotations

import json

import fingerprint

UUID_ONE = "123e4567-e89b-12d3-a456-426614174000"
UUID_TWO = "223e4567-e89b-12d3-a456-426614174000"


def _body(content: str) -> str:
    return json.dumps(
        {"model": "qwen-plus", "messages": [{"role": "user", "content": content}]},
        ensure_ascii=False,
    )


def test_sanitize_replaces_uuid_and_iso_timestamp() -> None:
    text = f"request {UUID_ONE} at 2026-12-20T10:11:12Z"
    sanitized = fingerprint.sanitize_text(text)

    assert UUID_ONE not in sanitized
    assert "2026-12-20T10:11:12Z" not in sanitized
    assert fingerprint.UUID_PLACEHOLDER in sanitized
    assert fingerprint.TIMESTAMP_PLACEHOLDER in sanitized


def test_fingerprint_stable_across_volatile_fields_and_key_order() -> None:
    first = _body(f"会话 {UUID_ONE} 时间 2026-12-20T10:11:12Z")
    second = json.dumps(
        {
            "messages": [
                {
                    "content": f"会话 {UUID_TWO} 时间 2026-12-21T11:12:13+08:00",
                    "role": "user",
                }
            ],
            "model": "qwen-plus",
        },
        ensure_ascii=False,
    )

    assert fingerprint.request_fingerprint("POST", "/v1/chat/completions", first) == (
        fingerprint.request_fingerprint("post", "/v1/chat/completions", second)
    )


def test_sanitize_replaces_32_hex_session_identifier() -> None:
    session_id = "c2ea57729a89492ba5b3312cd0279d4f"
    text = f"You're within a session (id={session_id})."

    sanitized = fingerprint.sanitize_text(text)

    assert session_id not in sanitized
    assert fingerprint.ID32_PLACEHOLDER in sanitized


def test_fingerprint_changes_when_prompt_changes() -> None:
    assert fingerprint.request_fingerprint(
        "POST", "/v1/chat/completions", _body("旧提示词")
    ) != fingerprint.request_fingerprint(
        "POST", "/v1/chat/completions", _body("新提示词")
    )


def test_diff_requests_reports_changed_field() -> None:
    recorded = _body("旧提示词")
    incoming = _body("新提示词")

    diff = fingerprint.diff_requests(recorded, incoming)

    assert diff
    assert any("messages" in item.path for item in diff)
    assert any("旧提示词" in item.recorded for item in diff)
    assert any("新提示词" in item.incoming for item in diff)


def test_summarize_request_contains_identifying_fields() -> None:
    summary = fingerprint.summarize_request(
        "POST", "/v1/chat/completions", _body("帮我规划今天的学习")
    )

    assert summary["method"] == "POST"
    assert summary["path"] == "/v1/chat/completions"
    assert summary["model"] == "qwen-plus"
    assert summary["message_count"] == 1
    assert "规划" in summary["preview"]