/**
 * AI 内容通道触发端点(单请求流):统一接口壳守卫与复验通过后,触发
 * python 聊天并订阅其会话事件流,AgentEvent 经加工层转 UI message 流
 * 式响应;失败臂仍为统一接口 JSON 判别,由前端失败态呈现。
 */
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";

import {
  getSessionEventCursor,
  readSessionAskUserState,
  subscribeSessionStream,
  triggerChat,
} from "@/share/ai/agent-client";
import { ApiError } from "@/config/error";
import { AI_ERROR } from "@/share/ai/error";
import { validateAskUserAnswers } from "@/share/ai/ask-user";
import { CHAT_ATTACHMENT_STATUS_PART } from "@/share/ai/chat-attachment-events";
import { createChatUiMessageStream } from "@/share/ai/chat-stream";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { extractAttachmentText } from "@/feature/chat/domain/chat-attachments";
import { ensureSessionModelConfig } from "@/feature/chat/application/usecases/session-config-sync";
import { recordChatModelCallUsage } from "@/feature/chat/application/usecases/context-usage";
import { getAgentModelConfig } from "@/feature/model-config/application/usecases/queries";
import {
  chatTriggerSchema,
  type ChatAttachmentInput,
  type ChatResolvedAttachment,
} from "@/feature/chat/validation";

export async function POST(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  let resolvedAttachments: ChatResolvedAttachment[] = [];
  // 用量回调上下文(USER-1):契约操作内解析落定,流式响应段闭包取用
  let usageCallbackContext: {
    userId: string;
    agentId: string;
    sessionId: string;
    contextLimit: number | null;
  } | null = null;
  const result = await withSessionApiContract(
    request,
    body,
    chatTriggerSchema,
    async (_userId, input) => {
      resolvedAttachments = await resolveAttachments(input.attachments);
      let deferredAskUserAnswer:
        | {
            replyId: string;
            toolCallId: string;
            answers: {
              question: string;
              selected: string[];
              other: string | null;
            }[];
          }
        | undefined;
      if (input.deferredAskUserAnswer !== undefined) {
        const states = await readSessionAskUserState(
          input.agentId,
          input.sessionId,
          cookie,
        );
        const invocation = states.find(
          (state) =>
            state.toolCallId === input.deferredAskUserAnswer?.toolCallId &&
            state.replyId === input.deferredAskUserAnswer?.replyId,
        );
        if (invocation === undefined) {
          throw new ApiError(AI_ERROR.ASK_USER_NOT_FOUND);
        }
        if (invocation.status !== "deferred") {
          throw new ApiError(AI_ERROR.ASK_USER_NOT_PENDING);
        }
        const validated = validateAskUserAnswers(
          invocation.questions,
          input.deferredAskUserAnswer.answers,
        );
        if (!validated.ok) {
          throw new ApiError(AI_ERROR.ASK_USER_INVALID);
        }
        deferredAskUserAnswer = {
          replyId: input.deferredAskUserAnswer.replyId,
          toolCallId: input.deferredAskUserAnswer.toolCallId,
          answers: validated.answers,
        };
      }
      // AXY-62 发送前收敛:会话配置快照对齐 agent 当前绑定(一致零写入,
      // 运行中跳过本轮),详见 session-config-sync
      await ensureSessionModelConfig(input.agentId, input.sessionId, cookie);
      // 用量上限每请求解析一次(绑定→模型配置点查),解析失败按未配上限
      // (null)呈现;用量回调每请求闭包持有
      const modelConfig = await getAgentModelConfig(input.agentId);
      usageCallbackContext = {
        userId: _userId,
        agentId: input.agentId,
        sessionId: input.sessionId,
        contextLimit: modelConfig?.contextLimit ?? null,
      };
      // Msg 发送者名试点固定为 user,个性化署名归后续轮;重放位点取自
      // 触发前的持久化 checkpoint,订阅只重放本轮事件,上一轮残帧(已
      // 结束 run 的重放缓冲)全部位于位点之前被滤除
      const eventCursor = await getSessionEventCursor(
        input.agentId,
        input.sessionId,
        cookie,
      );
      await triggerChat(
        {
          agentId: input.agentId,
          sessionId: input.sessionId,
          text: input.text,
          attachments: resolvedAttachments,
          senderName: "user",
          ...(deferredAskUserAnswer === undefined
            ? {}
            : { deferredAskUserAnswer }),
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
    stream: createUIMessageStream({
      execute: async ({ writer }) => {
        // 附件状态瞬态部件先行下发:解析失败的附件按消息内序号通知前端
        // 即时标记(不入消息历史,持久状态随框架库元数据还原)
        const failed = resolvedAttachments
          .map((attachment, index) => ({ attachment, index }))
          .filter(({ attachment }) => attachment.status === "failed")
          .map(({ attachment, index }) => ({
            filename: attachment.filename,
            index,
          }));
        if (failed.length > 0) {
          writer.write({
            type: CHAT_ATTACHMENT_STATUS_PART,
            data: { failed },
          });
        }
        const usageContext = usageCallbackContext;
        writer.merge(
          createChatUiMessageStream(result.data, {
            onModelCallUsage: usageContext
              ? async ({ inputTokens, outputTokens }) => {
                  const usedTokens = await recordChatModelCallUsage(
                    usageContext.userId,
                    usageContext.agentId,
                    usageContext.sessionId,
                    { inputTokens, outputTokens },
                  );
                  return {
                    usedTokens,
                    contextLimit: usageContext.contextLimit,
                  };
                }
              : undefined,
          }),
        );
      },
    }),
  });
}

/** 附件解析装配:逐附件解析文本并判定状态(word 解析库经依赖选型
    ADR 接入前,解析不出文本的附件一律按无法读取处理)。 */
async function resolveAttachments(
  attachments: ChatAttachmentInput[],
): Promise<ChatResolvedAttachment[]> {
  return Promise.all(
    attachments.map(async ({ filename, mediaType, dataUrl }) => {
      const text = await extractAttachmentText({
        filename,
        mediaType,
        dataUrl,
      });
      return { filename, mediaType, status: text ? "ok" : "failed", text };
    }),
  );
}
