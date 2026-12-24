/**
 * AskUser 活跃答案回传端点(AXY-67,D-03):校验会话归属/挂起态/当前回复
 * 的待作答 invocation/答案逐题规则后,经 agent-client 回传
 * ExternalExecutionResultEvent 并订阅续流,返回 UI message 流。
 */
import { createUIMessageStreamResponse } from "ai";

import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { ApiError } from "@/config/error";
import { AI_ERROR } from "@/share/ai/error";
import {
  getSessionEventCursor,
  getSessionStatus,
  readSessionAskUserState,
  resumeChatWithAskUserAnswer,
  subscribeSessionStream,
} from "@/share/ai/agent-client";
import {
  validateAskUserAnswers,
  type AskUserQuestion,
} from "@/share/ai/ask-user";
import { createChatUiMessageStream } from "@/share/ai/chat-stream";
import { askUserAnswerRequestSchema } from "@/feature/chat/validation";

export async function POST(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  let pendingQuestions: AskUserQuestion[] = [];
  let pendingToolCallId = "";
  let pendingReplyId = "";
  const result = await withSessionApiContract(
    request,
    body,
    askUserAnswerRequestSchema,
    async (_userId, input) => {
      const status = await getSessionStatus(
        input.agentId,
        input.sessionId,
        cookie,
      );
      if (status !== "awaiting_external_result") {
        throw new ApiError(AI_ERROR.ASK_USER_NOT_PENDING);
      }
      const states = await readSessionAskUserState(
        input.agentId,
        input.sessionId,
        cookie,
      );
      const invocation = states.find(
        (state) =>
          state.toolCallId === input.toolCallId &&
          state.replyId === input.replyId,
      );
      if (invocation === undefined) {
        throw new ApiError(AI_ERROR.ASK_USER_NOT_FOUND);
      }
      if (invocation.status !== "pending") {
        throw new ApiError(AI_ERROR.ASK_USER_NOT_PENDING);
      }
      const validated = validateAskUserAnswers(
        invocation.questions,
        input.answers,
      );
      if (!validated.ok) {
        throw new ApiError(AI_ERROR.ASK_USER_INVALID);
      }
      pendingQuestions = invocation.questions;
      pendingToolCallId = input.toolCallId;
      pendingReplyId = input.replyId;
      const eventCursor = await getSessionEventCursor(
        input.agentId,
        input.sessionId,
        cookie,
      );
      await resumeChatWithAskUserAnswer(
        {
          agentId: input.agentId,
          sessionId: input.sessionId,
          replyId: input.replyId,
          toolCallId: input.toolCallId,
          answers: validated.answers,
        },
        cookie,
      );
      return subscribeSessionStream(input.agentId, input.sessionId, cookie, {
        signal: request.signal,
        after: eventCursor,
      });
    },
  );
  if (!result.ok) {
    return respondWith(result);
  }
  return createUIMessageStreamResponse({
    stream: createChatUiMessageStream(result.data, {
      askUserInvocations: [
        {
          toolCallId: pendingToolCallId,
          replyId: pendingReplyId,
          questions: pendingQuestions,
        },
      ],
    }),
  });
}
