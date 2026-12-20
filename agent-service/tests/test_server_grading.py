"""简答批改端点单测(AXY-46/AXY-51;桩面=框架构件 ADR-0029:CredentialFactory
与模型调用以桩替换,access 为直注桩对象,经端点函数直调)。回执 wire 形
真值表=Next 侧 agentGradingResultSchema(src/share/ai/agent-client.ts,
pointText camelCase 逐字对齐,改动须两侧同步)。AXY-51:载荷增 agent_id,
批改消息组装含绑定 agent system_prompt(实现归 plan_and_implement,预期红)。"""

import pytest
from fastapi import HTTPException
from types import SimpleNamespace

from agentscope.app.access import ResourceKind
from agentscope.message import TextBlock

import endpoints.grading as grading
from endpoints.grading import ChatModelConfigIn, GradingPointOut, GradingRequest, grade_short_answer

CONFIG = ChatModelConfigIn(
    type="dashscope", credential_id="cred-1", model="qwen-x"
)

REQUEST = GradingRequest(
    agent_id="agt-bound-1",
    chat_model_config=CONFIG,
    stem="TCP 三次握手的顺序是什么?",
    key_points=["客户端先发 SYN", "服务端回 SYN-ACK", "客户端再发 ACK"],
    answer="先 SYN,然后服务端回 SYN-ACK。",
)

VALID_OUTPUT = (
    '[{"point_text": "客户端先发 SYN", "answered": true, "comment": "答上"},'
    ' {"point_text": "服务端回 SYN-ACK", "answered": true, "comment": "答上"},'
    ' {"point_text": "客户端再发 ACK", "answered": false, "comment": "缺第三次握手"}]'
)


class FakeChatResponse:
    """模型回执桩:仅承载 ChatResponse.content 的 TextBlock 消费面。"""

    def __init__(self, text: str) -> None:
        self.content = [{"type": "text", "text": text}]


class FakeModel:
    """模型桩:记录构造与调用载荷,按用例注入输出文本或异常。"""

    calls: list = []
    output_text = ""
    content_blocks: list | None = None
    raised: Exception | None = None

    class Parameters:
        def __init__(self, **kwargs) -> None:
            self.kwargs = kwargs

    def __init__(self, *, credential, model, parameters, stream=True) -> None:
        self.state = {
            "credential": credential,
            "model": model,
            "parameters": parameters,
            "stream": stream,
            "messages": None,
        }
        FakeModel.calls.append(self.state)

    async def __call__(self, messages, **kwargs) -> FakeChatResponse:
        self.state["messages"] = messages
        if FakeModel.raised is not None:
            raise FakeModel.raised
        response = FakeChatResponse(FakeModel.output_text)
        if FakeModel.content_blocks is not None:
            response.content = FakeModel.content_blocks
        return response


class FakeCredential:
    def __init__(self) -> None:
        self.model_cls = FakeModel

    def get_chat_model_class(self):
        return self.model_cls

    def get_chat_model_classes(self):
        return [self.model_cls]


class FakeCredentialFactory:
    credential = None
    last_data = None

    @classmethod
    def from_dict(cls, data):
        cls.last_data = data
        return cls.credential


class FakeAccess:
    """access 服务桩:记录解析调用,按用例注入凭据记录或异常;get_resource
    回含 system_prompt 的 agent 视图桩(AXY-51 消息组装消费面)。"""

    system_prompt = "你是学习陪伴助手,点评务求简短具体。"

    def __init__(self, record=None, raised=None) -> None:
        self.calls = []
        self.record = record
        self.raised = raised
        self.agent_views = []

    async def resolve_credential(self, user_id, credential_id):
        self.calls.append((user_id, credential_id))
        if self.raised is not None:
            raise self.raised
        return self.record

    async def get_resource(self, user_id, kind, resource_id):
        self.agent_views.append((user_id, kind, resource_id))
        if self.raised is not None:
            raise self.raised
        return SimpleNamespace(
            data=SimpleNamespace(system_prompt=self.system_prompt)
        )


def _access(record=None, raised=None) -> FakeAccess:
    return FakeAccess(
        record=record or SimpleNamespace(data={"api_key": "k-1"}),
        raised=raised,
    )


@pytest.fixture
def grading_env(monkeypatch):
    """框架构件桩面:CredentialFactory/模型类注入桩,逐例复位。"""
    monkeypatch.setattr(grading, "CredentialFactory", FakeCredentialFactory)
    FakeCredentialFactory.credential = FakeCredential()
    FakeCredentialFactory.last_data = None
    FakeModel.calls = []
    FakeModel.output_text = VALID_OUTPUT
    FakeModel.content_blocks = None
    FakeModel.raised = None
    return FakeCredentialFactory


async def test_g01_grades_points_with_runtime_model_construction(grading_env):
    """G-01 正常批改:运行时模式构造模型(凭据解析→工厂→模型类),单次
    调用携题干/要点/作答,回执逐点 camelCase pointText 与 Next 契约对齐。"""
    access = _access()
    result = await grade_short_answer(request=REQUEST, user_id="u-1", access=access)

    assert access.calls == [("u-1", "cred-1")]
    assert FakeCredentialFactory.last_data == {"api_key": "k-1"}
    assert len(FakeModel.calls) == 1
    built = FakeModel.calls[0]
    assert built["model"] == "qwen-x"
    assert built["credential"] is FakeCredentialFactory.credential
    prompt_text = built["messages"][0].get_text_content()
    for fragment in (REQUEST.stem, *REQUEST.key_points, REQUEST.answer):
        assert fragment in prompt_text
    assert result == {
        "points": [
            {"answered": True, "pointText": "客户端先发 SYN", "comment": "答上"},
            {"answered": True, "pointText": "服务端回 SYN-ACK", "comment": "答上"},
            {
                "answered": False,
                "pointText": "客户端再发 ACK",
                "comment": "缺第三次握手",
            },
        ]
    }


async def test_g02_fenced_json_output_is_extracted(grading_env):
    """G-02 围栏输出:模型以 ```json 代码块包裹 JSON 时照常提取解析。"""
    FakeModel.output_text = f"批改结果如下:\n```json\n{VALID_OUTPUT}\n```\n请参考。"
    result = await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert len(result["points"]) == 3


async def test_g03_invalid_json_output_is_422(grading_env):
    """G-03 解析不合规(非 JSON)归一 422。"""
    FakeModel.output_text = "我觉得答得不错。"
    with pytest.raises(HTTPException) as exc_info:
        await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert exc_info.value.status_code == 422


async def test_g04_empty_points_output_is_422(grading_env):
    """G-04 解析不合规(空数组)归一 422:零逐点回执无判定意义。"""
    FakeModel.output_text = "[]"
    with pytest.raises(HTTPException) as exc_info:
        await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert exc_info.value.status_code == 422


async def test_g05_malformed_item_is_422(grading_env):
    """G-05 条目缺字段/类型错(pydantic 协议面校验)归一 422。"""
    FakeModel.output_text = '[{"point_text": "客户端先发 SYN"}]'
    with pytest.raises(HTTPException) as exc_info:
        await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert exc_info.value.status_code == 422


async def test_g06_model_failure_is_503(grading_env):
    """G-06 模型调用异常归一 503。"""
    FakeModel.raised = RuntimeError("provider down")
    with pytest.raises(HTTPException) as exc_info:
        await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert exc_info.value.status_code == 503


async def test_g07_credential_failure_is_503(grading_env):
    """G-07 凭据解析异常归一 503。"""
    with pytest.raises(HTTPException) as exc_info:
        await grade_short_answer(
            request=REQUEST,
            user_id="u-1",
            access=_access(raised=RuntimeError("credential missing")),
        )
    assert exc_info.value.status_code == 503


def test_g08_point_out_wire_camel_case():
    """G-08 wire 契约锁定:回执条目字段名与 Next agentGradingResultSchema
    camelCase 逐字对齐(改动须两侧同步)。"""
    assert GradingPointOut.model_fields.keys() >= {"answered", "point_text", "comment"}


async def test_g09_message_carries_agent_persona_and_contract(grading_env):
    """G-09 批改消息组装(AXY-51):消息含绑定 agent system_prompt、题干/
    要点/作答与 JSON 输出契约(逐点单一档),固定提示词模板不再参与。"""
    access = _access()
    result = await grade_short_answer(request=REQUEST, user_id="u-1", access=access)
    assert access.agent_views == [("u-1", ResourceKind.AGENT, REQUEST.agent_id)]
    built = FakeModel.calls[0]
    prompt_text = built["messages"][0].get_text_content()
    assert FakeAccess.system_prompt in prompt_text
    assert "JSON" in prompt_text
    assert REQUEST.stem in prompt_text
    assert result["points"][0]["pointText"] == "客户端先发 SYN"


async def test_g10_single_grading_call_disables_stream(grading_env):
    """G-10 单次批改通道关闭流式:模型构造 stream=False，回执为完整响应对象。"""
    await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert FakeModel.calls[0]["stream"] is False


async def test_g11_text_blocks_from_agentscope_are_extracted(grading_env):
    """G-11 真实回执块形态:AgentScope TextBlock 对象(非 dict)也能提取文本。"""
    FakeModel.content_blocks = [TextBlock(text=VALID_OUTPUT)]
    result = await grade_short_answer(request=REQUEST, user_id="u-1", access=_access())
    assert len(result["points"]) == 3

