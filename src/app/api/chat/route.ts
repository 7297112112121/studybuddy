/**
 * AI 内容通道触发端点(单请求流):统一接口壳守卫与复验通过后,触发
 * python 聊天并订阅其会话事件流,AgentEvent 经加工层转 UI message 流
 * 式响应;失败臂仍为统一接口 JSON 判别,由前端失败态呈现。
 */
import { createUIMessageStreamResponse } from "ai";

import {
  getSessionEventCursor,
  subscribeSessionStream,
  triggerChat,
} from "@/share/ai/agent-client";
import { createChatUiMessageStream } from "@/share/ai/chat-stream";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { extractAttachmentText } from "@/feature/chat/domain/chat-attachments";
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
  const result = await withSessionApiContract(
    request,
    body,
    chatTriggerSchema,
    async (_userId, input) => {
      const attachments = await resolveAttachments(input.attachments);
      // Msg 发送者名试点固定为 user,个性化署名归后续轮;重放位点取自
      // 触发前的持久化 checkpoint,订阅只重放本轮事件,上一轮残帧(已
      // 结束 run 的重放缓冲)全部位于位点之前被滤除
      const eventCursor = await getSessionEventCursor(
        input.agentId,
        input.sessionId,
        cookie,
      );
      await triggerChat({ ...input, attachments, senderName: "user" }, cookie);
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
    stream: createChatUiMessageStream(result.data),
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
