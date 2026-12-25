"""录制文件 JSONL 契约、脱敏与场景目录约定（AXY-53）。"""

from __future__ import annotations

import json
import os
import re
from collections import deque
from collections.abc import Iterable, Mapping
from pathlib import Path

from pydantic import BaseModel, Field, ValidationError

RECORDING_FILENAME = "recording.jsonl"
MANIFEST_FILENAME = "manifest.json"
EVENTS_FILENAME = "events.jsonl"
AUTHORIZATION_FILENAME = "authorization.json"
COUNTER_FILENAME = "live-calls.json"

REPORTS_ROOT = Path("reports/ai-acceptance")
_SCENARIO_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")

# 写入录制文件前必须剥离的鉴权/凭据头（大小写不敏感比较）。
REDACTED_HEADERS = frozenset(
    {
        "authorization",
        "x-api-key",
        "api-key",
        "openai-organization",
        "x-goog-api-key",
        "anthropic-api-key",
    }
)


class RecordedRequest(BaseModel):
    method: str
    path: str
    headers: dict[str, str] = Field(default_factory=dict)
    body: str
    content_type: str | None = None


class RecordedResponse(BaseModel):
    status: int
    headers: dict[str, str] = Field(default_factory=dict)
    content_type: str = "application/json"
    body: str | None = None
    chunks: list[str] = Field(default_factory=list)
    stream: bool = False


class RecordingEntry(BaseModel):
    seq: int
    fingerprint: str
    request: RecordedRequest
    response: RecordedResponse
    recorded_at: str
    operator: str


class ScenarioBusyError(RuntimeError):
    """同一场景已有活动录制/回放运行。"""


def scenario_dir_for(scenario: str, reports_root: Path = REPORTS_ROOT) -> Path:
    """场景目录路径；场景名不合法时抛 ValueError。"""
    if not _SCENARIO_RE.match(scenario) or scenario in {".", ".."}:
        raise ValueError(f"invalid scenario name: {scenario!r}")
    return Path(reports_root) / scenario


def recording_path(scenario_dir: Path) -> Path:
    return Path(scenario_dir) / RECORDING_FILENAME


def manifest_path(scenario_dir: Path) -> Path:
    return Path(scenario_dir) / MANIFEST_FILENAME


def events_path(scenario_dir: Path) -> Path:
    return Path(scenario_dir) / EVENTS_FILENAME


def redact_headers(headers: Mapping[str, str]) -> dict[str, str]:
    """剥离凭据头，返回小写键的请求头。"""
    redacted: dict[str, str] = {}
    for key, value in headers.items():
        lowered = key.lower()
        if lowered in REDACTED_HEADERS:
            continue
        redacted[lowered] = str(value)
    return redacted


def load_recording(path: Path) -> list[RecordingEntry]:
    target = Path(path)
    if not target.exists():
        return []
    entries: list[RecordingEntry] = []
    with target.open("r", encoding="utf-8") as handle:
        for line_number, raw_line in enumerate(handle, start=1):
            line = raw_line.strip()
            if not line:
                continue
            try:
                entries.append(RecordingEntry.model_validate_json(line))
            except (ValidationError, ValueError) as error:
                raise ValueError(
                    f"invalid recording entry at {target}:{line_number}"
                ) from error
    return entries


def append_recording(path: Path, entry: RecordingEntry) -> None:
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("a", encoding="utf-8") as handle:
        handle.write(entry.model_dump_json() + "\n")


class RecordingIndex:
    """回放用录制索引：按指纹队列顺序消费。"""

    def __init__(self, entries: Iterable[RecordingEntry]) -> None:
        ordered = sorted(entries, key=lambda item: item.seq)
        self._queues: dict[str, deque[RecordingEntry]] = {}
        for entry in ordered:
            self._queues.setdefault(entry.fingerprint, deque()).append(entry)

    def take(self, fingerprint: str) -> RecordingEntry | None:
        queue = self._queues.get(fingerprint)
        if not queue:
            return None
        return queue.popleft()

    def unconsumed(self) -> list[RecordingEntry]:
        remaining = [entry for queue in self._queues.values() for entry in queue]
        return sorted(remaining, key=lambda item: item.seq)

    def remaining(self) -> int:
        return sum(len(queue) for queue in self._queues.values())


def read_manifest(scenario_dir: Path) -> dict:
    target = manifest_path(scenario_dir)
    if not target.exists():
        return {}
    return json.loads(target.read_text(encoding="utf-8"))


def load_live_call_count(scenario_dir: Path) -> int:
    """转发授权模块的真实调用计数读取（场景目录同源契约）。"""
    from authorization import load_live_call_count as _load

    return _load(scenario_dir)


def write_manifest(scenario_dir: Path, manifest: dict) -> None:
    target = manifest_path(scenario_dir)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )


class ScenarioLock:
    """场景单活动运行锁（BR-11）。"""

    def __init__(self, lock_path: Path) -> None:
        self._lock_path = lock_path
        self._fd: int | None = None

    def _acquire(self) -> None:
        if self._fd is not None:
            return
        try:
            self._fd = os.open(
                self._lock_path,
                os.O_CREAT | os.O_EXCL | os.O_WRONLY,
            )
        except FileExistsError as error:
            raise ScenarioBusyError(
                f"scenario is already running: {self._lock_path.parent}"
            ) from error
        os.write(self._fd, str(os.getpid()).encode("ascii"))

    def __enter__(self) -> "ScenarioLock":
        self._acquire()
        return self

    def __exit__(self, exc_type, exc, tb) -> bool:
        if self._fd is not None:
            os.close(self._fd)
            self._fd = None
        try:
            self._lock_path.unlink()
        except FileNotFoundError:
            pass
        return False


def acquire_scenario_lock(scenario_dir: Path) -> ScenarioLock:
    directory = Path(scenario_dir)
    directory.mkdir(parents=True, exist_ok=True)
    lock = ScenarioLock(directory / ".scenario.lock")
    lock._acquire()
    return lock