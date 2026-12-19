"""场景领域事件（EV-01~EV-08）追加与读取（AXY-53）。"""

from __future__ import annotations

from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field


class EventRecord(BaseModel):
    event: str
    payload: dict[str, Any] = Field(default_factory=dict)
    ts: str


def append_event(scenario_dir: Path, event: str, payload: dict[str, Any]) -> None:
    """向 events.jsonl 追加一条事件（自动补 ts）。"""
    raise NotImplementedError("AXY-53 events.append_event")


def read_events(scenario_dir: Path) -> list[EventRecord]:
    """读取场景事件列表（缺失返回空列表）。"""
    raise NotImplementedError("AXY-53 events.read_events")