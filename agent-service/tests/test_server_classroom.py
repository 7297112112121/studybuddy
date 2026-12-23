"""课堂代码写工具工厂场景单测(六工具:查询/创建/改写/语言切换/重命名/
删除,C-01~C-09,场景编号对照 product_design 场景建模与测试先行步骤
《场景测试用例表》)。

桩接边界(ADR-0029):adapters 取数为桩面,registry 为真值表;
monkeypatch 逐例隔离自动还原。断言预留,预期红,等待工厂实现。
"""

import json

import pytest
from agentscope.state import AgentState

from adapters.classroom import InternalApiError
from tool import server_classroom
from tool.delete_guard import (
    PENDING_INTENT_KEY,
    DeleteTarget,
    build_delete_confirmation_questions,
    build_pending_intent,
)
from tool.registry import INTERNAL_TOOL_REGISTRY

CLASSROOM_TOOL_KEYS = (
    "classroom_query",
    "classroom_create",
    "classroom_update",
    "classroom_set_language",
    "classroom_rename",
    "classroom_delete",
)


def test_c01_registry_contains_classroom_tool_keys():
    """C-01 注册表真值表:六个课堂代码工具 key 均已登记。"""
    for key in CLASSROOM_TOOL_KEYS:
        assert key in INTERNAL_TOOL_REGISTRY


@pytest.fixture
def classroom_adapter(monkeypatch):
    """课堂代码适配器桩面:按用例注入取数结果或异常。"""
    state = {"calls": [], "result": None, "raised": None}

    async def fake_call(fn_name: str, *args):
        state["calls"].append((fn_name, *args))
        if state["raised"] is not None:
            raise state["raised"]
        return state["result"]

    monkeypatch.setattr(
        server_classroom,
        "list_classroom_codes",
        lambda *a: fake_call("list_classroom_codes", *a),
    )
    monkeypatch.setattr(
        server_classroom,
        "get_classroom_code",
        lambda *a: fake_call("get_classroom_code", *a),
    )
    monkeypatch.setattr(
        server_classroom,
        "create_classroom_code",
        lambda *a: fake_call("create", *a),
    )
    monkeypatch.setattr(
        server_classroom,
        "save_classroom_code",
        lambda *a: fake_call("save", *a),
    )
    monkeypatch.setattr(
        server_classroom,
        "rename_classroom_code",
        lambda *a: fake_call("rename", *a),
    )
    monkeypatch.setattr(
        server_classroom,
        "delete_classroom_code",
        lambda *a: fake_call("delete", *a),
    )
    return state


def _invoke(tool):
    return tool._func if hasattr(tool, "_func") else tool


def _last_block(chunk) -> str:
    return chunk.content[-1].text


async def test_c02_query_tool_reads_list_and_code(classroom_adapter):
    """C-02 查询工具两类读:列表元数据(含指针)与指定份内容,经统一接口
    (S-1③)。"""
    tool = server_classroom.create_classroom_query_tool({"cookie": "c-1"})

    classroom_adapter["result"] = {
        "items": [{"id": "code-1", "name": "冒泡排序"}],
        "lastOpenedCodeId": "code-1",
    }
    await _invoke(tool)(kind="list")
    classroom_adapter["result"] = {
        "id": "code-1",
        "name": "冒泡排序",
        "content": "print(1)",
        "language": "python",
        "updatedAt": "2026-12-16T00:00:00.000Z",
    }
    chunk = await _invoke(tool)(kind="code", codeId="code-1")

    kinds = [call[0] for call in classroom_adapter["calls"]]
    assert kinds == ["list_classroom_codes", "get_classroom_code"]
    payload = json.loads(_last_block(chunk))
    assert payload["content"] == "print(1)"


async def test_c03_create_tool_writes_via_unified_api(classroom_adapter):
    """C-03 创建工具:合法名称经统一接口写,回执 created(S-2,AC-1)。"""
    classroom_adapter["result"] = {
        "id": "code-2",
        "name": "冒泡排序",
        "content": None,
        "language": "python",
        "updatedAt": "2026-12-16T00:00:00.000Z",
    }
    tool = server_classroom.create_classroom_create_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(name="冒泡排序")

    assert classroom_adapter["calls"][0][0] == "create"
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "created"
    assert payload["codeId"] == "code-2"
    assert chunk.state.value == "running"


async def test_c04_update_tool_overwrites_content(classroom_adapter):
    """C-04 改写工具:content+language 原子覆盖写(语言沿用既有档位),
    回执 updated(S-1④,AC-2)。"""
    classroom_adapter["result"] = None
    tool = server_classroom.create_classroom_update_tool(
        {"cookie": "c-1", "user_id": "u-1"}
    )

    chunk = await _invoke(tool)(codeId="code-1", content="for i in range(10):")

    kinds = [call[0] for call in classroom_adapter["calls"]]
    assert kinds[0] == "get_classroom_code"  # 读既有档位
    assert kinds[-1] == "save"
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "updated"
    assert payload["codeId"] == "code-1"


async def test_c05_set_language_tool_reads_then_saves(classroom_adapter):
    """C-05 语言切换工具:读既有内容→新语言覆盖保存,回执 updated
    (S-4,C-5/D-05)。"""
    classroom_adapter["result"] = {
        "id": "code-1",
        "name": "冒泡排序",
        "content": "print(1)",
        "language": "python",
        "updatedAt": "2026-12-16T00:00:00.000Z",
    }
    tool = server_classroom.create_classroom_set_language_tool(
        {"cookie": "c-1"}
    )

    chunk = await _invoke(tool)(codeId="code-1", language="javascript")

    kinds = [call[0] for call in classroom_adapter["calls"]]
    assert kinds == ["get_classroom_code", "save"]
    save_args = classroom_adapter["calls"][1][1:]
    assert save_args[1]["language"] == "javascript"  # 覆盖保存载荷含新语言
    assert save_args[1]["content"] == "print(1)"  # 内容不变
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "updated"


async def test_c06_rename_tool_reports_renamed_action(classroom_adapter):
    """C-06 重命名工具:经名称端点写,回执 renamed(动作词汇区别于 updated)
    (S-3,AC-3)。"""
    classroom_adapter["result"] = {
        "id": "code-1",
        "name": "选择排序",
        "language": "python",
        "updatedAt": "2026-12-16T00:00:00.000Z",
    }
    tool = server_classroom.create_classroom_rename_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(codeId="code-1", name="选择排序")

    assert classroom_adapter["calls"][0][0] == "rename"
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "renamed"
    assert payload["codeId"] == "code-1"


async def test_c07_write_failure_reports_error_without_write(classroom_adapter):
    """C-07 写失败:统一接口错误码进入错误块,回执说明原因(S-6,AC-5)。"""
    classroom_adapter["raised"] = InternalApiError("INVALID_INPUT")
    tool = server_classroom.create_classroom_create_tool({"cookie": "c-1"})

    chunk = await _invoke(tool)(name="冒泡排序")

    assert "INVALID_INPUT" in _last_block(chunk)
    assert chunk.state.value == "error"


def _delete_target() -> DeleteTarget:
    return DeleteTarget(
        target_type="classroom", target_id="code-1", name="冒泡排序"
    )


def _pending_state(delete_evidence_state, *, questions, **kwargs):
    state = delete_evidence_state(questions, **kwargs)
    state.middle_context[PENDING_INTENT_KEY] = build_pending_intent(
        state.reply_id, _delete_target(), questions
    )
    return state


async def test_c08_delete_tool_first_call_requires_ask_user_confirmation(
    classroom_adapter,
):
    """C-08 删除工具首次调用:取目标规范名称并写待确认意图,回执要求
    逐字调用 AskUser 的确认题,不调删除端点(BR-5 未经确认不删除)。"""
    classroom_adapter["result"] = {"id": "code-1", "name": "冒泡排序"}
    tool = server_classroom.create_classroom_delete_tool(
        {"cookie": "c-1", "user_id": "u-1"}
    )
    state = AgentState(session_id="session-1")
    state.reply_id = "reply-1"

    chunk = await _invoke(tool)(codeId="code-1", _agent_state=state)

    kinds = [call[0] for call in classroom_adapter["calls"]]
    assert kinds == ["get_classroom_code"]
    assert "delete" not in kinds
    text = _last_block(chunk)
    assert "AskUser" in text
    assert "冒泡排序" in text
    assert "确认删除" in text
    intent = state.middle_context[PENDING_INTENT_KEY]
    assert intent["reply_id"] == "reply-1"
    assert intent["target_id"] == "code-1"
    assert intent["questions"] == build_delete_confirmation_questions(
        _delete_target()
    )


async def test_c09_delete_tool_executes_only_with_confirmed_evidence(
    classroom_adapter, delete_evidence_state
):
    """C-09 删除工具同回复内 AskUser 选择「确认删除」→ 调删除端点,
    回执 deleted 且清除待确认意图。"""
    classroom_adapter["result"] = {"id": "code-1", "name": "冒泡排序"}
    questions = build_delete_confirmation_questions(_delete_target())
    state = _pending_state(delete_evidence_state, questions=questions)
    tool = server_classroom.create_classroom_delete_tool(
        {"cookie": "c-1", "user_id": "u-1"}
    )

    chunk = await _invoke(tool)(codeId="code-1", _agent_state=state)

    kinds = [call[0] for call in classroom_adapter["calls"]]
    assert kinds == ["get_classroom_code", "delete"]
    assert classroom_adapter["calls"][1] == ("delete", "code-1", "c-1")
    payload = json.loads(_last_block(chunk))
    assert payload["action"] == "deleted"
    assert payload["codeId"] == "code-1"
    assert PENDING_INTENT_KEY not in state.middle_context
    assert chunk.metadata == {
        "classroom_changed": {"action": "deleted", "codeId": "code-1"}
    }


async def test_c10_delete_tool_other_answer_never_deletes(
    classroom_adapter, delete_evidence_state
):
    """C-10 用户填写「其他」而非确认删除 → 零删除。"""
    classroom_adapter["result"] = {"id": "code-1", "name": "冒泡排序"}
    questions = build_delete_confirmation_questions(_delete_target())
    state = _pending_state(
        delete_evidence_state,
        questions=questions,
        selected=[],
        other="先留着吧",
    )
    tool = server_classroom.create_classroom_delete_tool(
        {"cookie": "c-1", "user_id": "u-1"}
    )

    chunk = await _invoke(tool)(codeId="code-1", _agent_state=state)

    kinds = [call[0] for call in classroom_adapter["calls"]]
    assert kinds == ["get_classroom_code"]
    assert "未执行任何删除操作" in _last_block(chunk)
    assert PENDING_INTENT_KEY not in state.middle_context
