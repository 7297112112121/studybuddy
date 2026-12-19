"""AXY-53 诊断材料只读聚合契约测试。"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import httpx
import pytest

import bundle
from recording import MANIFEST_FILENAME, RECORDING_FILENAME, EVENTS_FILENAME


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def test_build_bundle_aggregates_and_keeps_sources_readonly(
    scenario_dir: Path, tmp_path: Path
) -> None:
    manifest = {
        "scenario": "demo",
        "operator": "ai",
        "mode": "record",
        "model_config": "验收用模型配置",
    }
    (scenario_dir / MANIFEST_FILENAME).write_text(
        json.dumps(manifest, ensure_ascii=False), encoding="utf-8"
    )
    (scenario_dir / RECORDING_FILENAME).write_text(
        '{"seq":1,"fingerprint":"fp","request":{"method":"POST","path":"/x","body":"{}"},'
        '"response":{"status":200,"content_type":"text/plain","body":"ok"},'
        '"recorded_at":"2026-12-20T00:00:00Z","operator":"ai"}\n',
        encoding="utf-8",
    )
    (scenario_dir / EVENTS_FILENAME).write_text(
        '{"event":"EV-01","payload":{"scenario":"demo"},"ts":"2026-12-20T00:00:00Z"}\n',
        encoding="utf-8",
    )
    ui_dir = tmp_path / "ui"
    ui_dir.mkdir()
    (ui_dir / "trace.zip").write_bytes(b"trace-bytes")
    (ui_dir / "console.log").write_text("no errors", encoding="utf-8")
    out_dir = tmp_path / "bundle-out"
    session_data = {"messages": [{"role": "assistant", "content": "答复"}]}

    before = {
        name: _sha(scenario_dir / name)
        for name in (MANIFEST_FILENAME, RECORDING_FILENAME, EVENTS_FILENAME)
    }

    result = bundle.build_bundle(
        scenario_dir,
        out_dir,
        session_data=session_data,
        session_meta={"agent_id": "agt-1", "session_id": "s-1"},
        ui_artifacts_dir=ui_dir,
        generated_at="2026-12-20T10:00:00Z",
    )

    assert result == out_dir
    bundle_manifest = json.loads(
        (out_dir / MANIFEST_FILENAME).read_text(encoding="utf-8")
    )
    assert bundle_manifest["scenario"] == "demo"
    assert bundle_manifest["operator"] == "ai"
    assert bundle_manifest["generated_at"] == "2026-12-20T10:00:00Z"
    assert bundle_manifest["session_included"] is True
    assert bundle_manifest["session"] == {"agent_id": "agt-1", "session_id": "s-1"}
    assert sorted(bundle_manifest["ui_artifacts"]) == ["console.log", "trace.zip"]
    assert json.loads((out_dir / "session.json").read_text(encoding="utf-8")) == session_data
    assert (out_dir / RECORDING_FILENAME).exists()
    assert (out_dir / EVENTS_FILENAME).exists()
    assert (out_dir / "ui" / "trace.zip").read_bytes() == b"trace-bytes"
    assert before == {
        name: _sha(scenario_dir / name)
        for name in (MANIFEST_FILENAME, RECORDING_FILENAME, EVENTS_FILENAME)
    }


def test_build_bundle_fails_on_missing_scenario(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        bundle.build_bundle(tmp_path / "missing", tmp_path / "out")


def test_build_bundle_without_session_or_ui_marks_absent(
    scenario_dir: Path, tmp_path: Path
) -> None:
    (scenario_dir / MANIFEST_FILENAME).write_text(
        json.dumps({"scenario": "demo", "operator": "human"}), encoding="utf-8"
    )
    (scenario_dir / RECORDING_FILENAME).write_text("", encoding="utf-8")

    out_dir = bundle.build_bundle(
        scenario_dir, tmp_path / "out", generated_at="2026-12-20T10:00:00Z"
    )

    bundle_manifest = json.loads(
        (out_dir / MANIFEST_FILENAME).read_text(encoding="utf-8")
    )
    assert bundle_manifest["session_included"] is False
    assert bundle_manifest["ui_artifacts"] == []


def test_fetch_session_messages_uses_existing_chat_messages_endpoint() -> None:
    seen: dict[str, object] = {}
    payload = {
        "ok": True,
        "data": [{"id": "m-1", "role": "assistant", "parts": [{"type": "text", "text": "答复"}]}],
    }

    def handler(request: httpx.Request) -> httpx.Response:
        seen["path"] = request.url.path
        seen["params"] = dict(request.url.params)
        seen["cookie"] = request.headers.get("cookie")
        return httpx.Response(200, json=payload)

    with httpx.Client(
        transport=httpx.MockTransport(handler), base_url="http://next.test"
    ) as client:
        result = bundle.fetch_session_messages(
            base_url="http://next.test",
            cookie="c=1",
            agent_id="agt-1",
            session_id="s-1",
            client=client,
        )

    assert seen["path"] == "/api/chat/messages"
    assert seen["params"] == {"agentId": "agt-1", "sessionId": "s-1"}
    assert seen["cookie"] == "c=1"
    assert result == payload