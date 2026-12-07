/**
 * chat 域请求(入参)wire 契约单一真源:聊天触发端点入参 schema(AI SDK
 * transport 线上形状——目标 id 与 UI 消息列)与会话列表读端点查询参数
 * schema;校验规则在 src/validation/chat。
 */
import { z } from "zod";

import {
  CHAT_HISTORY_DEFAULT,
  CHAT_HISTORY_MAX,
  CHAT_TEXT_MAX,
} from "@/validation/chat";

/** transport 线上 UI 消息的消费面(text 部件承载文本,其余部件放行)。 */
const chatUiMessageSchema = z.object({
  id: z.string(),
  role: z.string(),
  parts: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});

/** 聊天触发入参:目标 agent/会话由会话选择器提供(python 端所有权校验
    兜底);文本从末条用户消息的 text 部件派生,非空且不越界(UI maxLength
    同源挡第一道,此处后端兜底)。 */
export const chatTriggerSchema = z
  .object({
    agentId: z.string().min(1),
    sessionId: z.string().min(1),
    messages: z.array(chatUiMessageSchema).min(1),
  })
  .transform((value) => ({
    agentId: value.agentId,
    sessionId: value.sessionId,
    text:
      [...value.messages]
        .reverse()
        .find((message) => message.role === "user")
        ?.parts.filter((part) => part.type === "text")
        .map((part) => part.text ?? "")
        .join("") ?? "",
  }))
  .refine((value) => value.text.length >= 1, {
    path: ["text"],
    message: "chat.error.textRequired", // 消息必填
  })
  .refine((value) => value.text.length <= CHAT_TEXT_MAX, {
    path: ["text"],
    message: "chat.error.textTooLong", // 上限 2000 字
  });

export type ChatTriggerInput = z.infer<typeof chatTriggerSchema>;

/** 会话列表查询参数契约:目标 agent,读端点入参单一来源。 */
export const chatSessionsQuerySchema = z.object({
  agentId: z.string().min(1),
});

/** 会话创建入参契约:目标 agent(模型配置由服务端默认装配,不入线上形状)。 */
export const chatSessionCreateSchema = z.object({
  agentId: z.string().min(1),
});

/** 会话历史查询参数契约:目标 agent/会话与页容量(query 字符串经 coerce
    转数值,缺省取默认页容量)。 */
export const chatMessagesQuerySchema = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(CHAT_HISTORY_MAX)
    .default(CHAT_HISTORY_DEFAULT),
});
