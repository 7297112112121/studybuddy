"""AI 出题入库工具（题库工具组成员；server_* 服务端执行形）。

模型把整批题目作为工具入参生成，工具经题库资源半边调统一接口端点
整批入库；回执 metadata 携 quiz 事件载荷，由题库事件桥中间件发布。
事件名与值形与 Next 侧 src/share/ai/bank-events.ts 契约逐字对齐
（硬约束，改动须两侧同步）。凭据经闭包注入（holder 活引用），cookie
透传给资源半边。
"""

from agentscope.tool import FunctionTool, ToolChunk

from adapters.bank import create_questions

QUIZ_CHANGED_EVENT = "quiz_changed"
QUIZ_FAILED_EVENT = "quiz_failed"


def create_quiz_generate_tool(credential: dict[str, str]) -> FunctionTool:
    """工厂：出题入库工具（题库工具组成员；写成功回执 created）。"""

    async def quiz_generate_tool(
        subject: str,
        chapter: str,
        questions: list[dict],
    ) -> ToolChunk:
        """为用户把整批出好的题目按科目与章节存进题库。

        Args:
            subject: 科目名称（必填，不超过 50 字）。
            chapter: 章节名称（必填，不超过 50 字）。
            questions: 题目数组（1~50 题；每题含题型 type（choice/
                true_false/short_answer）、题干 stem、选项 options、
                答案 answer、答案要点 keyPoints）。
        """
        # TODO: 实现归编码阶段（调 create_questions、成功/失败臂回执、
        # metadata 携事件载荷、审计留痕）
        raise NotImplementedError("实现归编码阶段")

    return FunctionTool(quiz_generate_tool)
