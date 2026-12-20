/**
 * 预定义域的 drizzle 表定义;wire 契约在 src/feature/preset-agent/validation.ts
 * (校验单一真源)。来源登记是 Next 侧业务数据(ADR-0029),承载防重
 * (BR-02,唯一约束原子判定)、已添加态判定与删除释放(BR-05);
 * agent 本体在框架存储,本表以框架 agent id 为键、不设外键。
 */
import { snakeCase, text, timestamp } from "drizzle-orm/pg-core";
import { uniqueIndex } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 预定义实例来源登记:管理员对同一预定义至多一个在册实例
 * (BR-02);删除实例时随链清理释放,允许再次添加(AC-5)。
 */
export const presetAgentRegistry = pgTable(
  "preset_agent_registry",
  {
    id: text().primaryKey(),
    /** 预定义定义标识(定义文件 presetId,防重键)。 */
    presetId: text().notNull(),
    /** 属主管理员(添加操作者,实例属主一致)。 */
    userId: text().notNull(),
    /** 框架 agent 实例 id(添加两步事务的第二步回填)。 */
    agentId: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("preset_agent_registry_preset_user_unique").on(
      t.presetId,
      t.userId,
    ),
    uniqueIndex("preset_agent_registry_agent_unique").on(t.agentId),
  ],
);
