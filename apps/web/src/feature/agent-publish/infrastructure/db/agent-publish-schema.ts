/**
 * 发布域的 drizzle 表定义;wire 契约在 src/feature/agent-publish/validation.ts(校验单一
 * 真源)。agent 发布状态是 Next 侧业务数据,agent 本体在框架存储
 * (python 侧),本表以框架 agent id 为键、不设外键。
 */
import { boolean, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * agent 发布状态,发布可见性的唯一真源;缺行一律视为未发布
 * (AXY-31 语义反转,默认不可见),新建 agent 时显式插入未发布行。
 */
export const agentPublishState = pgTable("agent_publish_state", {
  agentId: text().primaryKey(),
  published: boolean().notNull().default(false),
  memoryEnabled: boolean("memory_enabled").notNull().default(false),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
