/**
 * 文件作用:工作台域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import {
  jsonb,
  snakeCase,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import type { WorkbenchCardType } from "@/feature/workbench/validation";

const pgTable = snakeCase.table;

/**
 * 作用:工作台摆放单行表,账号天然唯一(每账号至多一份,BR-04/INV-1);
 * cards 为有序卡片类型列表(无重复,INV-2),空列表即已保存态的空摆放
 * (INV-4);无记录即默认态,默认三卡读取时派生不落库(INV-3/BR-01)。
 */
export const workbenchLayout = pgTable(
  "workbench_layout",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    cards: jsonb().$type<WorkbenchCardType[]>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("workbench_layout_user_unique").on(t.userId)],
);
