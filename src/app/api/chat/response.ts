/**
 * chat 域响应(出参)wire 契约单一真源:agent 摘要与聊天会话摘要;
 * 客户端响应复验引用同一 schema。
 */
import { z } from "zod";

/** agent 摘要:列 agent 读端点成功载荷(createdAt 供会话作用域取最新)。 */
export const chatAgentViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  createdAt: z.string(),
});

export type ChatAgentView = z.infer<typeof chatAgentViewSchema>;

/** 聊天会话摘要:会话列表读端点成功载荷(未命名会话 name 为 null)。 */
export const chatSessionViewSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  isRunning: z.boolean(),
  updatedAt: z.string(),
});

export type ChatSessionView = z.infer<typeof chatSessionViewSchema>;

/** 聊天消息视图:会话历史读端点成功载荷(UI message 的 text 部件子形,
    客户端 setMessages 直用)。 */
export const chatMessageViewSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  parts: z.array(z.object({ type: z.literal("text"), text: z.string() })),
});

export type ChatMessageView = z.infer<typeof chatMessageViewSchema>;
