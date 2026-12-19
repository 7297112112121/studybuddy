"""诊断材料只读聚合契约（AXY-53）。"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import httpx


def fetch_session_messages(
    *,
    base_url: str,
    cookie: str,
    agent_id: str,
    session_id: str,
    client: httpx.Client | None = None,
) -> dict[str, Any]:
    """经既有 Next 会话消息读取接口拉取会话消息（只读）。"""
    raise NotImplementedError("AXY-53 bundle.fetch_session_messages")


def build_bundle(
    scenario_dir: Path,
    out_dir: Path,
    *,
    session_data: dict[str, Any] | None = None,
    session_meta: dict[str, Any] | None = None,
    ui_artifacts_dir: Path | None = None,
    generated_at: str | None = None,
) -> Path:
    """只读聚合场景目录 → bundle 目录并返回该目录路径。

    场景目录缺失 recording.jsonl 或 manifest.json 时抛 FileNotFoundError。
    """
    raise NotImplementedError("AXY-53 bundle.build_bundle")