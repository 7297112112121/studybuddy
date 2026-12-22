/**
 * 文件作用:观测域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import {
  index,
  integer,
  jsonb,
  snakeCase,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import type {
  ModelCallInput,
  ModelCallOutput,
} from "@/feature/observability/validation";

const pgTable = snakeCase.table;

/**
 * 作用:观测会话聚合根,按来源 + 来源侧业务动作标识唯一;随首条模型调用
 * 记录创建,记录清理后消失。lastCallAt 供会话列表按最近时间排序。
 */
export const observabilitySession = pgTable(
  "observability_session",
  {
    id: uuid().primaryKey().defaultRandom(),
    source: text().notNull(),
    sessionKey: text().notNull(),
    userId: text().notNull(),
    agentId: text(),
    firstCallAt: timestamp({ withTimezone: true }).notNull(),
    lastCallAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("observability_session_source_key_unique").on(
      t.source,
      t.sessionKey,
    ),
    index("observability_session_last_call_at_idx").on(t.lastCallAt),
  ],
);

/**
 * 作用:模型调用记录单表,逐次追加、只读;调用标识业务唯一保证上报幂等,
 * 会话内序号唯一保证按时间顺序稳定展示;30 天到期清理走 createdAt 索引。
 */
export const observabilityModelCall = pgTable(
  "observability_model_call",
  {
    id: uuid().primaryKey().defaultRandom(),
    callId: text().notNull(),
    sessionId: uuid()
      .notNull()
      .references(() => observabilitySession.id, { onDelete: "cascade" }),
    sequence: integer().notNull(),
    model: text().notNull(),
    inputTokens: integer(),
    outputTokens: integer(),
    status: text().notNull(),
    missingParts: jsonb().$type<string[]>().notNull(),
    input: jsonb().$type<ModelCallInput | null>(),
    output: jsonb().$type<ModelCallOutput | null>(),
    startedAt: timestamp({ withTimezone: true }).notNull(),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("observability_model_call_call_id_unique").on(t.callId),
    unique("observability_model_call_session_sequence_unique").on(
      t.sessionId,
      t.sequence,
    ),
    index("observability_model_call_session_started_idx").on(
      t.sessionId,
      t.startedAt,
    ),
    index("observability_model_call_created_at_idx").on(t.createdAt),
  ],
);
