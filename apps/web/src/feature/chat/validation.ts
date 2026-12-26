/**
 * chat 域校验单一真源:规则常量(消息文本界限与历史页容量)与 wire 契约
 * (触发端点、会话端点入参/查询 schema,读端点响应视图 schema 及其组合);
 * UI 控件 maxLength、服务端复验与客户端响应复验同源引用本文件。
 */
import { z } from "zod";

import {
  ASK_USER_PART,
  askUserAnswersSchema,
  askUserDataSchema,
} from "@/share/ai/ask-user";

export const CHAT_TEXT_MAX = 2000;

/** 历史消息默认拉取条数(页面载入的最新一页)。 */
export const CHAT_HISTORY_DEFAULT = 10;

/** 历史消息单页上限(与 python messages 端点 limit 硬界同源)。 */
export const CHAT_HISTORY_MAX = 200;

/** 单条消息附件数上限。 */
export const CHAT_ATTACHMENT_MAX_COUNT = 10;

/** 单个附件大小上限(字节)。 */
export const CHAT_ATTACHMENT_MAX_BYTES = 51_200;

/** 允许的附件扩展名(提出者格式名 word/md/txt 的落地面)。 */
export const CHAT_ATTACHMENT_ALLOWED_EXTENSIONS = [
  ".doc",
  ".docx",
  ".md",
  ".txt",
] as const;

/** 附件扩展名 → IANA media type 映射(文件选择器 accept 与线上部件同源)。 */
export const CHAT_ATTACHMENT_MEDIA_TYPES = {
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".md": "text/markdown",
  ".txt": "text/plain",
} as const satisfies Record<
  (typeof CHAT_ATTACHMENT_ALLOWED_EXTENSIONS)[number],
  string
>;

/** 附件消息在线上消息列表中的独立 Msg 名(python 侧按 name 整条区分)。 */
export const CHAT_ATTACHMENT_MSG_NAME = "attachment";

/** data URL 中 base64 载荷的定位标记。 */
const BASE64_MARKER = ";base64,";

/** 解析附件扩展名(小写后缀匹配),不在允许清单内返回 null。 */
export function parseAttachmentExtension(
  filename: string,
): (typeof CHAT_ATTACHMENT_ALLOWED_EXTENSIONS)[number] | null {
  const lower = filename.toLowerCase();
  const hit = CHAT_ATTACHMENT_ALLOWED_EXTENSIONS.find((ext) =>
    lower.endsWith(ext),
  );
  return hit ?? null;
}

/** 判定 data URL(base64)载荷的字节长度,服务大小与空文件校验。 */
export function attachmentDataUrlByteSize(dataUrl: string): number {
  const markerAt = dataUrl.indexOf(BASE64_MARKER);
  if (markerAt < 0) return 0;
  const base64 = dataUrl.slice(markerAt + BASE64_MARKER.length);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

/** 触发端点线上附件(末条用户消息 file 部件的派生面,解析与状态判定上游完成)。 */
export const chatAttachmentInputSchema = z.object({
  filename: z.string().min(1),
  mediaType: z.string().min(1),
  dataUrl: z.string().min(1),
});
export type ChatAttachmentInput = z.infer<typeof chatAttachmentInputSchema>;

/** 解析后的触发附件 DTO(路由层产出,经触发端点装配为独立附件 Msg)。 */
export const chatResolvedAttachmentSchema = z.object({
  filename: z.string().min(1),
  mediaType: z.string().min(1),
  status: z.enum(["ok", "failed"]),
  text: z.string().nullable(),
});
export type ChatResolvedAttachment = z.infer<
  typeof chatResolvedAttachmentSchema
>;

/** python Msg 元数据中的附件元(read-back,历史重放还原 file 部件)。 */
export const chatMsgAttachmentMetaSchema = z.object({
  filename: z.string().min(1),
  mediaType: z.string().min(1),
  status: z.enum(["ok", "failed"]),
});
export type ChatMsgAttachmentMeta = z.infer<typeof chatMsgAttachmentMetaSchema>;
export const chatMsgAttachmentMetasSchema = z.array(
  chatMsgAttachmentMetaSchema,
);

/** transport 线上 UI 消息的消费面(text 部件承载文本,file 部件承载附件,
    其余部件放行)。 */
const chatUiMessageSchema = z.object({
  id: z.string(),
  role: z.string(),
  parts: z.array(
    z.object({
      type: z.string(),
      text: z.string().optional(),
      mediaType: z.string().optional(),
      filename: z.string().optional(),
      url: z.string().optional(),
    }),
  ),
});

/** 聊天触发入参:目标 agent/会话由会话选择器提供(python 端所有权校验
    兜底);文本与附件从末条用户消息的 text/file 部件派生,非空且不越界
    (UI maxLength 与选择时校验同源挡第一道,此处后端兜底)。 */
export const chatTriggerSchema = z
  .object({
    agentId: z.string().min(1),
    sessionId: z.string().min(1),
    messages: z.array(chatUiMessageSchema).min(1),
    // 稍后作答答案(AXY-67,BR-10):随触发请求携带,由路由校验 invocation
    // 状态后落入主 user 消息 metadata
    deferredAskUserAnswer: z
      .object({
        replyId: z.string().min(1),
        toolCallId: z.string().min(1),
        answers: askUserAnswersSchema,
      })
      .optional(),
  })
  .transform((value) => {
    const lastUser = [...value.messages]
      .reverse()
      .find((message) => message.role === "user");
    return {
      agentId: value.agentId,
      sessionId: value.sessionId,
      text:
        lastUser?.parts
          .filter((part) => part.type === "text")
          .map((part) => part.text ?? "")
          .join("") ?? "",
      attachments:
        lastUser?.parts
          .filter((part) => part.type === "file")
          .map((part) => ({
            filename: part.filename ?? "",
            mediaType: part.mediaType ?? "",
            dataUrl: part.url ?? "",
          })) ?? [],
      ...(value.deferredAskUserAnswer === undefined
        ? {}
        : { deferredAskUserAnswer: value.deferredAskUserAnswer }),
    };
  })
  .refine((value) => value.text.length >= 1, {
    path: ["text"],
    message: "chat.error.textRequired", // 消息必填
  })
  .refine((value) => value.text.length <= CHAT_TEXT_MAX, {
    path: ["text"],
    message: "chat.error.textTooLong", // 上限 2000 字
  })
  .refine((value) => value.attachments.length <= CHAT_ATTACHMENT_MAX_COUNT, {
    path: ["attachments"],
    message: "chat.error.attachmentTooMany", // 附件数上限
  })
  .refine(
    (value) =>
      value.attachments.every(
        (attachment) => parseAttachmentExtension(attachment.filename) !== null,
      ),
    {
      path: ["attachments"],
      message: "chat.error.attachmentExtension", // 扩展名不在允许清单
    },
  )
  .refine(
    (value) =>
      value.attachments.every(
        (attachment) =>
          attachmentDataUrlByteSize(attachment.dataUrl) <=
          CHAT_ATTACHMENT_MAX_BYTES,
      ),
    {
      path: ["attachments"],
      message: "chat.error.attachmentTooLarge", // 单文件超 50KB
    },
  )
  .refine(
    (value) =>
      value.attachments.every(
        (attachment) => attachmentDataUrlByteSize(attachment.dataUrl) > 0,
      ),
    {
      path: ["attachments"],
      message: "chat.error.attachmentEmpty", // 空文件按拒绝处理
    },
  );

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

/** agent 消息预览:预览聚合读端点成功载荷(无会话/无消息 preview 与
    updatedAt 空串;updatedAt 供条目角标时间呈现)。 */
export const chatAgentPreviewViewSchema = z.object({
  agentId: z.string(),
  preview: z.string(),
  updatedAt: z.string(),
});
export const chatAgentPreviewViewsSchema = z.array(chatAgentPreviewViewSchema);
export type ChatAgentPreviewView = z.infer<typeof chatAgentPreviewViewSchema>;

/** 聊天消息视图的文本部件。 */
export const chatMessageTextPartSchema = z.object({
  type: z.literal("text"),
  text: z.string(),
});

/** 聊天消息视图的附件部件(历史重放还原,展示用,缺省状态视为可引用)。 */
export const chatMessageFilePartSchema = z.object({
  type: z.literal("file"),
  mediaType: z.string().min(1),
  filename: z.string().min(1),
  status: z.enum(["ok", "failed"]).optional(),
});
export type ChatMessageFilePart = z.infer<typeof chatMessageFilePartSchema>;

/** 聊天消息视图的 AskUser 卡片部件(历史重建还原,非 transient)。 */
export const chatMessageAskUserPartSchema = z.object({
  type: z.literal(ASK_USER_PART),
  id: z.string().min(1),
  data: askUserDataSchema,
});

/** 聊天消息视图:会话历史读端点成功载荷(UI message 的 text/file/ask-user
    部件子形,客户端 setMessages 直用)。 */
export const chatMessageViewSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  // 框架消息创建时间(AXY-30 补投核对的时间锚,老载荷容缺)
  createdAt: z.string().optional(),
  parts: z.array(
    z.union([
      chatMessageTextPartSchema,
      chatMessageFilePartSchema,
      chatMessageAskUserPartSchema,
    ]),
  ),
});

export type ChatMessageView = z.infer<typeof chatMessageViewSchema>;

/** 读端点响应复验组合:agent 清单、会话摘要清单、消息历史一页。 */
export const chatAgentViewsSchema = z.array(chatAgentViewSchema);
export const chatSessionViewsSchema = z.array(chatSessionViewSchema);
export const chatMessageViewsSchema = z.array(chatMessageViewSchema);

/** 会话历史读端点响应视图(USER-1):消息页 + 会话累计消耗(未落库折 0)
    + 绑定模型上下文上限(null=未登记,前端不计百分比)。 */
export const chatMessagesViewSchema = z.object({
  messages: chatMessageViewsSchema,
  usage: z.object({ usedTokens: z.number().int().nonnegative() }),
  contextLimit: z.number().int().nonnegative().nullable(),
});
export type ChatMessagesView = z.infer<typeof chatMessagesViewSchema>;

/** 会话创建回执契约:新会话资源 id。 */
export const chatSessionCreatedViewSchema = z.object({ id: z.string() });

/** AskUser 活跃答案回传入参(AXY-67,D-03):目标会话 + 待作答提问身份 + 答案。 */
export const askUserAnswerRequestSchema = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1),
  replyId: z.string().min(1),
  toolCallId: z.string().min(1),
  answers: askUserAnswersSchema,
});
export type AskUserAnswerRequest = z.infer<typeof askUserAnswerRequestSchema>;

/** 挂起回合中断入参(AXY-67,D-04)。 */
export const chatInterruptRequestSchema = z.object({
  agentId: z.string().min(1),
  sessionId: z.string().min(1),
});
export type ChatInterruptRequest = z.infer<typeof chatInterruptRequestSchema>;

/** 挂起回合中断回执:是否发生中断 + 被置为待稍后作答的 AskUser tool_call。 */
export const chatInterruptResultSchema = z.object({
  interrupted: z.boolean(),
  toolCallIds: z.array(z.string()),
});
export type ChatInterruptResult = z.infer<typeof chatInterruptResultSchema>;
