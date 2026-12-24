/**
 * 认证域 drizzle 表定义(Better Auth 核心四表,PM 最小形)。
 * 列属性名用 camelCase,DB 列名经 snakeCase.table 烘焙(drizzle-orm 1.0 RC)。
 * 骨架期字段为 Better Auth credential 场景最小集;better-auth 实装对接时
 * 按随包文档核对并补差(plan.md 登记任务)。
 */
import {
  index,
  integer,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** 账户名唯一索引名:BR-04/唯一冲突判定引用同一常量,防漂移。 */
export const USER_USERNAME_INDEX_NAME = "user_username";

export const user = pgTable(
  "user",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    username: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex(USER_USERNAME_INDEX_NAME).on(t.username)],
);

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    token: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    /** better-auth 1.7 session 模型必需字段(差量核对补差,可空) */
    ipAddress: text(),
    userAgent: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("session_token").on(t.token)],
);

/** credential 记录持密码摘要(永不存明文);OAuth 场景本期不启用。 */
export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: text().notNull(),
    accountId: text().notNull(),
    password: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id").on(t.userId)],
);

export const verification = pgTable("verification", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/**
 * CLI 访问令牌(ITEM-3):一用户一行(userId 主键),生成即覆盖旧值
 * (proposal D-06);仅存 SHA-256 摘要,明文只在签发响应出现一次(C-02)。
 */
export const cliToken = pgTable("cli_token", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  tokenHash: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
