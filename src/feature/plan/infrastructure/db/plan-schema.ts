/**
 * 文件作用:计划域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import { index, snakeCase, text, timestamp, uuid } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:计划单表,唯一实体,无状态字段——创建即存在、删除即消失;
 * 计划与日程条目为跨聚合引用(日程条目侧只存计划 ID,本表不持成员清单,
 * 归属完整性由 service 层保证:收纳时存在性校验、删除计划事务内解除归属)。
 * 起止时间为成员日程最早/最晚时间的派生值,不持久化。
 */
export const plan = pgTable(
  "plan",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    name: text().notNull(), // 1~50 字,入口校验见 plan/validation.ts
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("plan_user").on(t.userId)],
);
