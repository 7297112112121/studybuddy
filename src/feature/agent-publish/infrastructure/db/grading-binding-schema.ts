/**
 * 批改绑定表定义(AXY-51,发布域承载);wire 契约在
 * src/feature/agent-publish/validation.ts(校验单一真源)。平台级单值绑定:
 * 固定主键单行,agent 本体在框架存储(python 侧),agentId 不设外键
 * (与 agent_publish_state 同款立场)。
 */
import { snakeCase, text, timestamp } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** 平台级单行固定主键:批改业务同一时刻至多一个绑定(proposal BR-02/D-01)。 */
export const GRADING_BINDING_ROW_ID = "platform";

/**
 * 批改业务绑定,平台级单行;无行即未绑定(出厂回退,仿 AXY-49 回退语义)。
 * 绑定失效不回写本行(agent 删/下架为读面运行时推定,proposal BR-04/A-3)。
 */
export const gradingBinding = pgTable("grading_binding", {
  id: text().primaryKey(),
  agentId: text().notNull(),
  operatedBy: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
