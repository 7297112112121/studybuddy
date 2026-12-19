"""AI 出题入库工具（题库工具组成员；server_* 服务端执行形）。

模型把整批题目作为工具入参生成，工具经题库资源半边调统一接口端点
整批入库；回执 metadata 携 quiz 事件载荷，由题库事件桥中间件发布。
事件名与值形与 Next 侧 src/share/ai/bank-events.ts 契约逐字对齐
（硬约束，改动须两侧同步）。凭据经闭包注入（holder 活引用），cookie
透传给资源半边。
"""

import json
import logging

from agentscope.message import TextBlock, ToolResultState
from agentscope.permission import PermissionBehavior, PermissionDecision
from agentscope.tool import FunctionTool, ToolChunk

from adapters.bank import create_questions
from adapters.next_client import InternalApiError

logger = logging.getLogger(__name__)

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
        try:
            result = await create_questions(
                {"subject": subject, "chapter": chapter, "questions": questions},
                credential.get("cookie", ""),
            )
        except ValueError:
            return ToolChunk(
                content=[TextBlock(text="出题入库失败：入参非法。")],
                state=ToolResultState.ERROR,
                is_last=True,
            )
        except InternalApiError as error:
            logger.error(
                "出题入库失败 user_id=%s code=%s subject=%s chapter=%s",
                credential.get("user_id", ""),
                error.code,
                subject,
                chapter,
            )
            return ToolChunk(
                content=[TextBlock(text=f"出题入库失败：{error.code}")],
                metadata={QUIZ_FAILED_EVENT: {"reason": error.code}},
                state=ToolResultState.ERROR,
                is_last=True,
            )
        count = int(result["insertedCount"])
        logger.info(
            "题目已入库 count=%s user_id=%s session_id=%s subject=%s chapter=%s",
            count,
            credential.get("user_id", ""),
            credential.get("session_id", ""),
            subject,
            chapter,
        )
        return ToolChunk(
            content=[
                TextBlock(
                    text=json.dumps(
                        {"action": "created", "insertedCount": count},
                        ensure_ascii=False,
                    )
                ),
            ],
            # 事件载荷经 metadata 交由题库事件桥中间件发布(会话事件流)
            metadata={
                QUIZ_CHANGED_EVENT: {
                    "subject": subject,
                    "chapter": chapter,
                    "count": count,
                },
            },
            state=ToolResultState.RUNNING,
            is_last=True,
        )

    return FunctionTool(
        quiz_generate_tool,
        permission=PermissionDecision(
            behavior=PermissionBehavior.ALLOW,
            message="内部出题入库工具，无需确认。",
        ),
    )
