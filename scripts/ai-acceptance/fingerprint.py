"""请求指纹、脱敏与差异摘要纯函数（AXY-53）。

契约（见 docs/dev/AXY-53-ai-acceptance-replay/implementation-design.md）：
- sanitize_text: UUID 与 ISO 时间戳替换为占位符；
- normalize_body: JSON 解析后键排序、压缩空白、字符串脱敏，非 JSON 原样脱敏；
- request_fingerprint: sha256(method.upper() + " " + path + "\\n" + normalize_body)；
- diff_requests: 返回字段级差异列表（路径、录制值、来值，均截断）；
- summarize_request: 返回脱敏请求摘要 dict（method/path/model/message_count/preview）。
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

UUID_PLACEHOLDER = "<UUID>"
TIMESTAMP_PLACEHOLDER = "<TIMESTAMP>"


@dataclass(frozen=True)
class DiffItem:
    """字段级请求差异。"""

    path: str
    recorded: str
    incoming: str


def sanitize_text(text: str) -> str:
    """将易变字段替换为占位符。"""
    raise NotImplementedError("AXY-53 fingerprint.sanitize_text")


def normalize_body(raw_body: str) -> str:
    """规范化请求体用于指纹计算。"""
    raise NotImplementedError("AXY-53 fingerprint.normalize_body")


def request_fingerprint(method: str, path: str, body: str) -> str:
    """计算请求指纹（sha256 十六进制）。"""
    raise NotImplementedError("AXY-53 fingerprint.request_fingerprint")


def diff_requests(recorded_body: str, incoming_body: str) -> list[DiffItem]:
    """比较两个请求体，返回字段级差异。"""
    raise NotImplementedError("AXY-53 fingerprint.diff_requests")


def summarize_request(method: str, path: str, body: str) -> dict[str, Any]:
    """生成脱敏后的缺失/失配请求摘要。"""
    raise NotImplementedError("AXY-53 fingerprint.summarize_request")