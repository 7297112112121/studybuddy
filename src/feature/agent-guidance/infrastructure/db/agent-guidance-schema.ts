/**
 * 平台级 agent 引导配置域的 drizzle 表定义;入参契约在
 * src/feature/agent-guidance/validation.ts(校验单一真源)。配置是 Next 侧业务数据,agent 本体在框架存储,
 * 本表以框架 agent id 为键、不设外键(与发布状态表同词汇)。
 */
import { boolean, snakeCase, text, timestamp } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 平台级 agent 引导配置:主动发问开关与开头提示词(与框架系统提示分开
 * 存储,仅 Next 侧持有)。开关未启用或缺行即未配置,默认被动应答;启用
 * 时开头提示词必填(校验层约束),新建会话时装配并执行。
 */
export const agentGuidanceConfig = pgTable("agent_guidance_config", {
  agentId: text().primaryKey(),
  proactiveOnboarding: boolean().notNull().default(false),
  // 开头提示词,仅开关启用时有值(可空列,必填性在校验层)
  openingPrompt: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
