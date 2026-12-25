"""场景领域事件（EV-01~EV-08）追加与读取（AXY-53）。"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field, ValidationError

from recording import events_path


class EventRecord(BaseModel):
    event: str
    payload: dict[str, Any] = Field(default_factory=dict)
    ts: str


def append_event(scenario_dir: Path, event: str, payload: dict[str, Any]) -> None:
    """向 events.jsonl 追加一条事件（自动补 ts）。"""
    target = events_path(scenario_dir)
    target.parent.mkdir(parents=True, exist_ok=True)
    record = EventRecord(
        event=event,
        payload=payload,
        ts=datetime.now(timezone.utc).isoformat(),
    )
    with target.open("a", encoding="utf-8") as handle:
        handle.write(record.model_dump_json() + "\n")


def read_events(scenario_dir: Path) -> list[EventRecord]:
    """读取场景事件列表（缺失返回空列表）。"""
    target = events_path(scenario_dir)
    if not target.exists():
        return []
    records: list[EventRecord] = []
    with target.open("r", encoding="utf-8") as handle:
        for line_number, raw_line in enumerate(handle, start=1):
            line = raw_line.strip()
            if not line:
                continue
            try:
                records.append(EventRecord.model_validate_json(line))
            except (ValidationError, ValueError) as error:
                raise ValueError(
                    f"invalid event record at {target}:{line_number}"
                ) from error
    return records