/**
 * 职位域的 drizzle 表定义;wire 契约在 src/feature/position/validation.ts(校验单一
 * 真源)。职位是管理员维护的创建底稿,无发布语义、不进用户角色列表。
 */
import { snakeCase, text, timestamp, uuid } from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** 职位,独立聚合、存在性语义(删除即移出清单),名称唯一。 */
export const position = pgTable("position", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  basePrompt: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
