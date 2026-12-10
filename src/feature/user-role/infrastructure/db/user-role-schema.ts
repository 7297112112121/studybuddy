/**
 * 用户角色域的 drizzle 表定义;wire 契约在 src/feature/user-role/validation.ts(校验
 * 单一真源)。角色本体的框架形态是用户属主的框架 agent(python 侧存储),
 * 本表是 Next 侧元数据真源,以框架 agent id 为键、不设外键。
 */
import {
  index,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 用户级角色,归属用户的私有角色(他人不可见),每用户每职位至多一个。
 * 名称与提示词界限在 validation 层(名称 1–50 字、提示词 1–2000 字),
 * 库层只存值;所属职位只读不可迁移,职位删除不追溯本表行(不设外键,
 * 与平台级角色发布状态以框架 id 为键的词汇一致)。
 */
export const userRole = pgTable(
  "user_role",
  {
    // 框架 agent id 即角色唯一标识(角色与框架 agent 一对一)
    agentId: text().primaryKey(),
    userId: text().notNull(),
    positionId: uuid().notNull(),
    name: text().notNull(),
    prompt: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("user_role_user").on(t.userId),
    // 每用户每职位至多一个(应用层以同职位再创建转修改消除冲突,本约束兜底)
    uniqueIndex("user_role_user_position").on(t.userId, t.positionId),
  ],
);
