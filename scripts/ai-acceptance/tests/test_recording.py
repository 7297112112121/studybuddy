"""AXY-53 录制文件、脱敏与场景锁单元测试。"""

from __future__ import annotations

from pathlib import Path

import pytest

import recording
from recording import (
    REDACTED_HEADERS,
    RecordedRequest,
    RecordedResponse,
    RecordingEntry,
)


def test_redact_headers_strips_credentials() -> None:
    redacted = recording.redact_headers(
        {
            "Authorization": "Bearer sk-secret",
            "X-Api-Key": "key-secret",
            "Content-Type": "application/json",
            "X-Request-Id": "req-1",
        }
    )

    lowered = {key.lower() for key in redacted}
    assert not (lowered & set(REDACTED_HEADERS))
    assert "sk-secret" not in str(redacted)
    assert "key-secret" not in str(redacted)
    assert redacted.get("content-type") == "application/json" or (
        redacted.get("Content-Type") == "application/json"
    )


def test_scenario_dir_rejects_unsafe_scenario(tmp_path: Path) -> None:
    with pytest.raises(ValueError):
        recording.scenario_dir_for("../escape", tmp_path)


def test_append_and_load_recording_roundtrip(tmp_path: Path) -> None:
    path = tmp_path / "recording.jsonl"
    entry = RecordingEntry(
        seq=1,
        fingerprint="sha256:abc",
        request=RecordedRequest(
            method="POST",
            path="/v1/chat/completions",
            headers={"content-type": "application/json"},
            body='{"model":"qwen-plus"}',
            content_type="application/json",
        ),
        response=RecordedResponse(
            status=200,
            headers={"content-type": "application/json"},
            content_type="application/json",
            body='{"id":"x"}',
        ),
        recorded_at="2026-12-20T00:00:00Z",
        operator="human",
    )

    recording.append_recording(path, entry)
    loaded = recording.load_recording(path)

    assert loaded == [entry]


def test_recording_index_consumes_same_fingerprint_in_order() -> None:
    def make(seq: int, body: str) -> RecordingEntry:
        return RecordingEntry(
            seq=seq,
            fingerprint="fp-1",
            request=RecordedRequest(method="POST", path="/x", body="{}"),
            response=RecordedResponse(status=200, content_type="text/plain", body=body),
            recorded_at="2026-12-20T00:00:00Z",
            operator="human",
        )

    index = recording.RecordingIndex([make(1, "first"), make(2, "second")])

    assert index.remaining() == 2
    assert index.take("fp-1").response.body == "first"
    assert index.take("fp-1").response.body == "second"
    assert index.take("fp-1") is None
    assert index.remaining() == 0


def test_scenario_lock_blocks_concurrent_run(scenario_dir: Path) -> None:
    with recording.acquire_scenario_lock(scenario_dir):
        with pytest.raises(recording.ScenarioBusyError):
            recording.acquire_scenario_lock(scenario_dir)

    with recording.acquire_scenario_lock(scenario_dir):
        assert True