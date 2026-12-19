"""录制文件 JSONL 契约、脱敏与场景目录约定（AXY-53）。"""

from __future__ import annotations

from collections.abc import Iterable, Mapping
from pathlib import Path

from pydantic import BaseModel, Field

RECORDING_FILENAME = "recording.jsonl"
MANIFEST_FILENAME = "manifest.json"
EVENTS_FILENAME = "events.jsonl"
AUTHORIZATION_FILENAME = "authorization.json"
COUNTER_FILENAME = "live-calls.json"

REPORTS_ROOT = Path("reports/ai-acceptance")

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
    """场景目录路径。"""
    raise NotImplementedError("AXY-53 recording.scenario_dir_for")


def recording_path(scenario_dir: Path) -> Path:
    raise NotImplementedError("AXY-53 recording.recording_path")


def manifest_path(scenario_dir: Path) -> Path:
    raise NotImplementedError("AXY-53 recording.manifest_path")


def events_path(scenario_dir: Path) -> Path:
    raise NotImplementedError("AXY-53 recording.events_path")


def redact_headers(headers: Mapping[str, str]) -> dict[str, str]:
    """剥离凭据头，返回可写入录制文件的请求头。"""
    raise NotImplementedError("AXY-53 recording.redact_headers")


def load_recording(path: Path) -> list[RecordingEntry]:
    """读取录制文件（缺失返回空列表，格式非法抛 ValueError）。"""
    raise NotImplementedError("AXY-53 recording.load_recording")


def append_recording(path: Path, entry: RecordingEntry) -> None:
    """向录制文件追加一条交互记录。"""
    raise NotImplementedError("AXY-53 recording.append_recording")


class RecordingIndex:
    """回放用录制索引：按指纹队列顺序消费。"""

    def __init__(self, entries: Iterable[RecordingEntry]) -> None:
        raise NotImplementedError("AXY-53 recording.RecordingIndex.__init__")

    def take(self, fingerprint: str) -> RecordingEntry | None:
        """取出该指纹的下一条未消费记录；无则返回 None。"""
        raise NotImplementedError("AXY-53 recording.RecordingIndex.take")

    def unconsumed(self) -> list[RecordingEntry]:
        """返回全部未消费记录（按 seq 顺序）。"""
        raise NotImplementedError("AXY-53 recording.RecordingIndex.unconsumed")

    def remaining(self) -> int:
        raise NotImplementedError("AXY-53 recording.RecordingIndex.remaining")


def read_manifest(scenario_dir: Path) -> dict:
    raise NotImplementedError("AXY-53 recording.read_manifest")


def write_manifest(scenario_dir: Path, manifest: dict) -> None:
    raise NotImplementedError("AXY-53 recording.write_manifest")


class ScenarioLock:
    """场景单活动运行锁（BR-11）。"""

    def __enter__(self) -> "ScenarioLock":
        raise NotImplementedError("AXY-53 recording.ScenarioLock.__enter__")

    def __exit__(self, exc_type, exc, tb) -> bool:
        raise NotImplementedError("AXY-53 recording.ScenarioLock.__exit__")


def acquire_scenario_lock(scenario_dir: Path) -> ScenarioLock:
    """占用场景锁；已被占用抛 ScenarioBusyError。"""
    raise NotImplementedError("AXY-53 recording.acquire_scenario_lock")