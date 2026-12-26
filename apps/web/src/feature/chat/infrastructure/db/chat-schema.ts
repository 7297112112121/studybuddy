/**
 * 文件作用:chat 域的 drizzle 表定义(域内首个 db 属主);wire 契约单一
 * 真源在 share/ai/chat-context-usage-events.ts 与 feature/chat/validation.ts。
 */
import {
  index,
  integer,
  snakeCase,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:会话上下文用量聚合行(USER-1),会话单行、增量累计更新(只增
 * 不减);agentId+sessionId 唯一,userId 供越权读取过滤(非属主查不到);
 * lastChatInputTokens 为增量基准(chat 来源最后一次调用输入 token,null
 * = 尚无基准,首调用输入全额计入)。写链 best-effort,失败不阻塞对话。
 */
export const chatContextUsage = pgTable(
  "chat_context_usage",
  {
    id: uuid().primaryKey().defaultRandom(),
    agentId: text().notNull(),
    sessionId: text().notNull(),
    userId: text().notNull(),
    usedTokens: integer().notNull().default(0),
    lastChatInputTokens: integer(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("chat_context_usage_session_unique").on(t.agentId, t.sessionId),
    index("chat_context_usage_user_idx").on(t.userId),
  ],
);
