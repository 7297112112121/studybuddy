"""诊断材料只读聚合契约（AXY-53）。"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

from recording import (
    EVENTS_FILENAME,
    MANIFEST_FILENAME,
    RECORDING_FILENAME,
    events_path,
    manifest_path,
    recording_path,
)


def fetch_session_messages(
    *,
    base_url: str,
    cookie: str,
    agent_id: str,
    session_id: str,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    """经既有 Next 会话消息读取接口拉取会话消息（只读）。"""
    owns_client = client is None
    active_client = client or httpx.Client(
        base_url=base_url.rstrip("/"), timeout=30.0
    )
    try:
        url = f"{base_url.rstrip('/')}/api/chat/messages"
        response = active_client.get(
            url,
            params={"agentId": agent_id, "sessionId": session_id},
            headers={"cookie": cookie},
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("session messages response is not an object")
        return payload
    finally:
        if owns_client:
            active_client.close()


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def build_bundle(
    scenario_dir: Path,
    out_dir: Path,
    *,
    session_data: dict[str, Any] | None = None,
    session_meta: dict[str, Any] | None = None,
    ui_artifacts_dir: Path | None = None,
    generated_at: str | None = None,
) -> Path:
    """只读聚合场景目录 → bundle 目录并返回该目录路径。"""
    source_dir = Path(scenario_dir)
    source_manifest_path = manifest_path(source_dir)
    source_recording_path = recording_path(source_dir)
    if not source_manifest_path.exists() or not source_recording_path.exists():
        raise FileNotFoundError(f"scenario or recording not found: {source_dir}")

    source_manifest = json.loads(
        source_manifest_path.read_text(encoding="utf-8")
    )
    bundle_dir = Path(out_dir)
    bundle_dir.mkdir(parents=True, exist_ok=True)

    (bundle_dir / RECORDING_FILENAME).write_bytes(
        source_recording_path.read_bytes()
    )
    source_events_path = events_path(source_dir)
    if source_events_path.exists():
        (bundle_dir / EVENTS_FILENAME).write_bytes(
            source_events_path.read_bytes()
        )

    session_included = session_data is not None
    if session_included:
        (bundle_dir / "session.json").write_text(
            json.dumps(session_data, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    ui_artifacts: list[str] = []
    if ui_artifacts_dir is not None:
        source_ui = Path(ui_artifacts_dir)
        if not source_ui.exists():
            raise FileNotFoundError(f"ui artifacts dir not found: {source_ui}")
        target_ui = bundle_dir / "ui"
        target_ui.mkdir(parents=True, exist_ok=True)
        for item in sorted(source_ui.rglob("*")):
            if not item.is_file():
                continue
            relative = item.relative_to(source_ui)
            destination = target_ui / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_bytes(item.read_bytes())
            ui_artifacts.append(relative.as_posix())

    bundle_manifest: dict[str, Any] = dict(source_manifest)
    bundle_manifest.update(
        {
            "scenario": source_manifest.get("scenario", ""),
            "operator": source_manifest.get("operator", ""),
            "generated_at": generated_at or _utc_now(),
            "session_included": session_included,
            "session": dict(session_meta) if session_meta else {},
            "ui_artifacts": sorted(ui_artifacts),
        }
    )
    (bundle_dir / MANIFEST_FILENAME).write_text(
        json.dumps(bundle_manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return bundle_dir