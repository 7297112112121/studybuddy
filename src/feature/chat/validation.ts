/**
 * chat 域校验单一真源:规则常量(消息文本界限与历史页容量)与 wire 契约
 * (触发端点、会话端点入参/查询 schema,读端点响应视图 schema 及其组合);
 * UI 控件 maxLength、服务端复验与客户端响应复验同源引用本文件。
 */
import { z } from "zod";

export const CHAT_TEXT_MAX = 2000;

/** 历史消息默认拉取条数(页面载入的最新一页)。 */
export const CHAT_HISTORY_DEFAULT = 10;

/** 历史消息单页上限(与 python messages 端点 limit 硬界同源)。 */
export const CHAT_HISTORY_MAX = 200;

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
  // 框架消息创建时间(AXY-30 补投核对的时间锚,老载荷容缺)
  createdAt: z.string().optional(),
  parts: z.array(z.object({ type: z.literal("text"), text: z.string() })),
});

export type ChatMessageView = z.infer<typeof chatMessageViewSchema>;

/** 读端点响应复验组合:agent 清单、会话摘要清单、消息历史一页。 */
export const chatAgentViewsSchema = z.array(chatAgentViewSchema);
export const chatSessionViewsSchema = z.array(chatSessionViewSchema);
export const chatMessageViewsSchema = z.array(chatMessageViewSchema);

/** 会话创建回执契约:新会话资源 id。 */
export const chatSessionCreatedViewSchema = z.object({ id: z.string() });
