"""请求指纹、脱敏与差异摘要纯函数（AXY-53）。

契约（见 docs/dev/AXY-53-ai-acceptance-replay/implementation-design.md）：
- sanitize_text: UUID 与 ISO 时间戳替换为占位符；
- normalize_body: JSON 解析后键排序、压缩空白、字符串脱敏，非 JSON 原样脱敏；
- request_fingerprint: sha256(method.upper() + " " + path + "\\n" + normalize_body)；
- diff_requests: 返回字段级差异列表（路径、录制值、来值，均截断）；
- summarize_request: 返回脱敏请求摘要 dict（method/path/model/message_count/preview）。
"""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any

UUID_PLACEHOLDER = "<UUID>"
ID32_PLACEHOLDER = "<ID32>"
TIMESTAMP_PLACEHOLDER = "<TIMESTAMP>"

_UUID_RE = re.compile(
    r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
)
_ID32_RE = re.compile(r"\b[0-9a-fA-F]{32}\b")
_TIMESTAMP_RE = re.compile(
    r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?"
)

_PREVIEW_LIMIT = 200
_DIFF_VALUE_LIMIT = 200


@dataclass(frozen=True)
class DiffItem:
    """字段级请求差异。"""

    path: str
    recorded: str
    incoming: str


def sanitize_text(text: str) -> str:
    """将易变字段替换为占位符。"""
    text = _TIMESTAMP_RE.sub(TIMESTAMP_PLACEHOLDER, text)
    text = _UUID_RE.sub(UUID_PLACEHOLDER, text)
    return _ID32_RE.sub(ID32_PLACEHOLDER, text)


def _sanitize_value(value: Any) -> Any:
    if isinstance(value, str):
        return sanitize_text(value)
    if isinstance(value, list):
        return [_sanitize_value(item) for item in value]
    if isinstance(value, dict):
        return {key: _sanitize_value(item) for key, item in value.items()}
    return value


def _parse_or_none(raw_body: str) -> Any:
    try:
        return json.loads(raw_body)
    except (TypeError, ValueError):
        return None


def normalize_body(raw_body: str) -> str:
    """规范化请求体用于指纹计算。"""
    parsed = _parse_or_none(raw_body)
    if parsed is None:
        return sanitize_text(raw_body)
    sanitized = _sanitize_value(parsed)
    return json.dumps(
        sanitized, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    )


def request_fingerprint(method: str, path: str, body: str) -> str:
    """计算请求指纹（sha256 十六进制）。"""
    payload = f"{method.upper()} {path}\n{normalize_body(body)}"
    return f"sha256:{hashlib.sha256(payload.encode('utf-8')).hexdigest()}"


def _truncate(value: str) -> str:
    if len(value) <= _DIFF_VALUE_LIMIT:
        return value
    return value[: _DIFF_VALUE_LIMIT - 3] + "..."


def _display_value(value: Any) -> str:
    if isinstance(value, str):
        return _truncate(value)
    return _truncate(json.dumps(value, ensure_ascii=False, sort_keys=True))


def _walk_diff(
    recorded: Any, incoming: Any, path: str, diffs: list[DiffItem]
) -> None:
    if type(recorded) is not type(incoming):
        diffs.append(
            DiffItem(
                path=path,
                recorded=_display_value(recorded),
                incoming=_display_value(incoming),
            )
        )
        return
    if isinstance(recorded, dict):
        all_keys = sorted(set(recorded) | set(incoming))
        for key in all_keys:
            child = f"{path}.{key}" if path else str(key)
            if key not in recorded:
                diffs.append(
                    DiffItem(child, "<missing>", _display_value(incoming[key]))
                )
            elif key not in incoming:
                diffs.append(
                    DiffItem(child, _display_value(recorded[key]), "<missing>")
                )
            else:
                _walk_diff(recorded[key], incoming[key], child, diffs)
        return
    if isinstance(recorded, list):
        if len(recorded) != len(incoming):
            diffs.append(
                DiffItem(
                    path=f"{path}.length" if path else "length",
                    recorded=str(len(recorded)),
                    incoming=str(len(incoming)),
                )
            )
        for index, (left, right) in enumerate(zip(recorded, incoming)):
            child = f"{path}[{index}]"
            _walk_diff(left, right, child, diffs)
        return
    if recorded != incoming:
        diffs.append(
            DiffItem(
                path=path or "$",
                recorded=_display_value(recorded),
                incoming=_display_value(incoming),
            )
        )


def diff_requests(recorded_body: str, incoming_body: str) -> list[DiffItem]:
    """比较两个请求体，返回字段级差异。"""
    recorded = _parse_or_none(recorded_body)
    incoming = _parse_or_none(incoming_body)
    if recorded is None or incoming is None:
        if sanitize_text(recorded_body) != sanitize_text(incoming_body):
            return [
                DiffItem(
                    path="$",
                    recorded=_display_value(recorded_body),
                    incoming=_display_value(incoming_body),
                )
            ]
        return []
    diffs: list[DiffItem] = []
    _walk_diff(
        _sanitize_value(recorded), _sanitize_value(incoming), "", diffs
    )
    return diffs


def _content_text(content: Any) -> str:
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, dict) and isinstance(block.get("text"), str):
                parts.append(block["text"])
            elif isinstance(block, str):
                parts.append(block)
        return " ".join(parts)
    return ""


def summarize_request(method: str, path: str, body: str) -> dict[str, Any]:
    """生成脱敏后的缺失/失配请求摘要。"""
    parsed = _parse_or_none(body)
    model = ""
    message_count = 0
    text = ""
    if isinstance(parsed, dict):
        raw_model = parsed.get("model")
        model = raw_model if isinstance(raw_model, str) else ""
        messages = parsed.get("messages")
        if isinstance(messages, list):
            message_count = len(messages)
            pieces = [
                _content_text(item.get("content"))
                for item in messages
                if isinstance(item, dict)
            ]
            text = " ".join(piece for piece in pieces if piece)
    if not text:
        text = body
    preview = sanitize_text(text)
    if len(preview) > _PREVIEW_LIMIT:
        preview = preview[: _PREVIEW_LIMIT - 3] + "..."
    return {
        "method": method.upper(),
        "path": path,
        "model": model,
        "message_count": message_count,
        "preview": preview,
    }