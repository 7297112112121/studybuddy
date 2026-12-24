"""AI 出题入库工具单测(题库工具组成员;桩面=adapters 取数,registry
为真值表)。桩面边界对齐 test_server_plan.py:monkeypatch 工具模块引用
的资源半边函数,逐例注入取数结果或异常;经工具内层函数直调,断言回执
ToolChunk 的内容 JSON 与 metadata 事件载荷。事件名与值形以 Next 侧
src/share/ai/bank-events.ts 契约为真值表,逐字对齐断言先行。
"""

import json

import pytest

from adapters.next_client import InternalApiError
from tool import server_quiz
from tool.registry import INTERNAL_TOOL_REGISTRY
from tool.server_quiz import QUIZ_CHANGED_EVENT, QUIZ_FAILED_EVENT

QUIZ_KEY = "quiz_generate"

# 与 Next 侧契约逐字对齐(硬约束,改动须两侧同步)
NEXT_CONTRACT_EVENT_NAMES = ("quiz_changed", "quiz_failed")

CHOICE_QUESTION = {
    "type": "choice",
    "stem": "TCP 三次握手的顺序是什么?",
    "options": ["SYN→SYN-ACK→ACK", "ACK→SYN→SYN-ACK"],
    "answer": "SYN→SYN-ACK→ACK",
    "keyPoints": None,
}

BATCH = {
    "subject": "计算机网络",
    "chapter": "第三章",
    "questions": [CHOICE_QUESTION],
}


def test_p01_registry_contains_quiz_tool_key():
    """P-01 注册表真值表:出题工具 key 已登记。"""
    assert QUIZ_KEY in INTERNAL_TOOL_REGISTRY


def test_p01b_event_names_match_next_contract():
    """P-01b 契约对齐:python 侧事件名常量与 Next 侧逐字一致。"""
    assert QUIZ_CHANGED_EVENT == NEXT_CONTRACT_EVENT_NAMES[0]
    assert QUIZ_FAILED_EVENT == NEXT_CONTRACT_EVENT_NAMES[1]


@pytest.fixture
def bank_adapter(monkeypatch):
    """题库适配器桩面:按用例注入入库结果或异常。"""
    state = {"calls": [], "result": {}, "raised": None}

    async def fake_call(fn_name: str, *args):
        state["calls"].append((fn_name, *args))
        if state["raised"] is not None:
            raise state["raised"]
        return state["result"]

    monkeypatch.setattr(
        server_quiz, "create_questions", lambda *a: fake_call("create", *a)
    )
    return state


def _invoke(tool):
    return tool._func if hasattr(tool, "_func") else tool


def _last_block(chunk) -> str:
    return chunk.content[-1].text


async def test_p02_create_tool_batches_via_unified_api(bank_adapter):
    """P-02 出题入库:整批经统一接口端点入库,回执 JSON 携入库数量与
    变更事件载荷(科目/章节/数量)。"""
    bank_adapter["result"] = {"insertedCount": 3}
    tool = server_quiz.create_quiz_generate_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(
        subject=BATCH["subject"],
        chapter=BATCH["chapter"],
        questions=BATCH["questions"],
    )

    assert bank_adapter["calls"][0][0] == "create"
    payload = json.loads(_last_block(chunk))
    assert payload == {"action": "created", "insertedCount": 3}
    assert chunk.metadata[QUIZ_CHANGED_EVENT] == {
        "subject": "计算机网络",
        "chapter": "第三章",
        "count": 3,
    }
    assert chunk.state.value == "running"


async def test_p03_create_tool_invalid_input_arm(bank_adapter):
    """P-03 入参非法臂:资源半边抛 ValueError → 失败回执,不发事件。"""
    bank_adapter["raised"] = ValueError("bad payload")
    tool = server_quiz.create_quiz_generate_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(
        subject=BATCH["subject"],
        chapter=BATCH["chapter"],
        questions=BATCH["questions"],
    )

    assert "失败" in _last_block(chunk)
    assert chunk.state.value == "error"
    assert QUIZ_CHANGED_EVENT not in (chunk.metadata or {})


async def test_p04_create_tool_downstream_error_arm(bank_adapter):
    """P-04 下游失败臂:端点校验拒绝(INTERNAL_API_ERROR) → 失败回执
    携未完成事件载荷(原因=错误码),零入库由端点保证。"""
    bank_adapter["raised"] = InternalApiError("INVALID_INPUT")
    tool = server_quiz.create_quiz_generate_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(
        subject=BATCH["subject"],
        chapter=BATCH["chapter"],
        questions=BATCH["questions"],
    )

    assert "INVALID_INPUT" in _last_block(chunk)
    assert chunk.state.value == "error"
    assert chunk.metadata[QUIZ_FAILED_EVENT] == {"reason": "INVALID_INPUT"}
