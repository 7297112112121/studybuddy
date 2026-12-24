"""模型调用上下文快照组装：统一三路模型调用的输入/工具/输出表示。

快照字段与 Next 观测域 `modelCallSnapshotSchema` 对齐；本模块只做纯
转换，不发起网络调用。
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Sequence

logger = logging.getLogger(__name__)


def _iso_utc(value: datetime | None) -> str | None:
    """统一输出 UTC ISO 8601（Z 后缀）字符串。"""
    if value is None:
        return None
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _field(block: Any, name: str, default: Any = None) -> Any:
    if isinstance(block, dict):
        return block.get(name, default)
    return getattr(block, name, default)


def _block_type(block: Any) -> str | None:
    value = _field(block, "type")
    return value if isinstance(value, str) else None


def _serialize_data_payload(block: Any) -> Any:
    """附件数据块保留可 JSON 序列化的源信息（不丢内容类型）。"""
    if hasattr(block, "model_dump"):
        data = block.model_dump(mode="json")
        return data.get("source")
    source = _field(block, "source")
    if hasattr(source, "model_dump"):
        return source.model_dump(mode="json")
    return source


def _serialize_tool_output(output: Any) -> Any:
    if isinstance(output, str) or output is None:
        return output
    if isinstance(output, list):
        return [_serialize_context_block(item) for item in output]
    if hasattr(output, "model_dump"):
        return output.model_dump(mode="json")
    return output


def _serialize_context_block(block: Any) -> dict[str, Any] | None:
    """输入消息内容块归一：文本/思考/工具调用/工具结果/附件数据。"""
    block_type = _block_type(block)
    if block_type == "text":
        return {"type": "text", "text": str(_field(block, "text", ""))}
    if block_type == "thinking":
        return {"type": "thinking", "text": str(_field(block, "thinking", ""))}
    if block_type == "tool_call":
        return {
            "type": "tool_call",
            "id": str(_field(block, "id", "")),
            "name": str(_field(block, "name", "")),
            "input": _field(block, "input"),
        }
    if block_type == "tool_result":
        return {
            "type": "tool_result",
            "toolCallId": str(_field(block, "id", "")),
            "name": _field(block, "name"),
            "content": _serialize_tool_output(_field(block, "output")),
        }
    if block_type == "data":
        return {
            "type": "data",
            "mediaType": _field(_field(block, "source"), "media_type"),
            "payload": _serialize_data_payload(block),
        }
    return None


def _serialize_message(message: Any) -> dict[str, Any]:
    role = _field(message, "role", "user")
    content = _field(message, "content", [])
    if isinstance(content, str):
        blocks = [{"type": "text", "text": content}]
    else:
        blocks = [
            item
            for item in (
                _serialize_context_block(block) for block in (content or [])
            )
            if item is not None
        ]
    return {"role": role, "blocks": blocks}


def _normalize_tool(tool: Any) -> dict[str, Any]:
    """工具定义归一为 name/description/parameters（兼容 OpenAI function 形）。"""
    if hasattr(tool, "model_dump"):
        tool = tool.model_dump(mode="json")
    if isinstance(tool, dict) and isinstance(tool.get("function"), dict):
        function = tool["function"]
        return {
            "name": str(function.get("name", "")),
            "description": str(function.get("description", "")),
            "parameters": function.get("parameters", {}),
        }
    data = tool if isinstance(tool, dict) else {}
    return {
        "name": str(data.get("name", "")),
        "description": str(data.get("description", "")),
        "parameters": data.get("parameters", {}),
    }


def _serialize_output_block(block: Any) -> dict[str, Any] | None:
    block_type = _block_type(block)
    if block_type == "text":
        return {"type": "text", "text": str(_field(block, "text", ""))}
    if block_type == "thinking":
        return {"type": "thinking", "text": str(_field(block, "thinking", ""))}
    if block_type == "tool_call":
        return {
            "type": "tool_call",
            "id": str(_field(block, "id", "")),
            "name": str(_field(block, "name", "")),
            "input": _field(block, "input"),
        }
    return None


def _normalize_usage_count(value: Any) -> int | None:
    """用量计数归一：仅接受非负整数，其余按未提供处理。"""
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        return None
    return value


def _extract_usage_counts(output: Any) -> tuple[int | None, int | None]:
    """从模型输出读取输入/输出用量计数；缺失或非法留痕并归空。"""
    if output is None:
        return None, None
    usage = _field(output, "usage")
    if usage is None:
        logger.warning("模型调用未返回用量计数，按未提供记录")
        return None, None
    raw_input = _field(usage, "input_tokens")
    raw_output = _field(usage, "output_tokens")
    input_tokens = _normalize_usage_count(raw_input)
    output_tokens = _normalize_usage_count(raw_output)
    if input_tokens is None or output_tokens is None:
        logger.warning(
            "模型调用用量计数非法或缺失，按未提供记录 input_tokens=%r "
            "output_tokens=%r",
            raw_input,
            raw_output,
        )
    return input_tokens, output_tokens


def _output_blocks(output: Any) -> list[dict[str, Any]]:
    content = _field(output, "content")
    if content is None and isinstance(output, list):
        content = output
    if content is None and isinstance(output, dict):
        content = output.get("content")
    if content is None:
        return []
    return [
        item
        for item in (
            _serialize_output_block(block) for block in content
        )
        if item is not None
    ]


def build_model_call_snapshot(
    *,
    call_id: str,
    source: str,
    session_key: str,
    user_id: str,
    agent_id: str | None,
    model: str,
    started_at: datetime,
    completed_at: datetime | None,
    messages: Sequence[Any] | None,
    tools: Sequence[dict[str, Any]] | None,
    output: Any | None,
    finish_reason: str | None,
) -> dict[str, Any]:
    """构建一条模型调用快照（完整/不完整与缺失项由采集结果推导）。"""
    missing_parts: list[str] = []
    if messages is None:
        missing_parts.append("input")
    if tools is None:
        missing_parts.append("toolDefinitions")
    if output is None:
        missing_parts.append("output")
    if finish_reason is None:
        missing_parts.append("finishReason")

    input_payload = {
        "messages": (
            None
            if messages is None
            else [_serialize_message(message) for message in messages]
        ),
        "toolDefinitions": (
            None if tools is None else [_normalize_tool(tool) for tool in tools]
        ),
    }
    output_payload = {
        "blocks": None if output is None else _output_blocks(output),
        "finishReason": finish_reason,
    }
    input_tokens, output_tokens = _extract_usage_counts(output)

    return {
        "callId": call_id,
        "source": source,
        "sessionKey": session_key,
        "userId": user_id,
        "agentId": agent_id,
        "model": model,
        "inputTokens": input_tokens,
        "outputTokens": output_tokens,
        "startedAt": _iso_utc(started_at),
        "completedAt": _iso_utc(completed_at),
        "status": "complete" if not missing_parts else "incomplete",
        "missingParts": missing_parts,
        "input": input_payload,
        "output": output_payload,
    }