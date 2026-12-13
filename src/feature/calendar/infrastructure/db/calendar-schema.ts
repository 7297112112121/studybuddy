/**
 * 文件作用:日历域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import {
  date,
  index,
  integer,
  snakeCase,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:日历条目单表,唯一实体,无状态字段——创建即存在、删除即消失。
 */
export const calendarEntry = pgTable(
  "calendar_entry",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    entryDate: date({ mode: "string" }).notNull(),
    title: text().notNull(),
    content: text(), // 具体内容,纯文本不做格式化;可空(1.0 RC:列默认可空)
    startTime: time(), // 1.0 RC:列默认可空,无 .nullable() 链
    endTime: time(),
    // 跨聚合归属引用:只存计划 ID(无 FK,完整性由 plan 域 service 层保证),
    // 空=无计划状态;定序值仅「归属计划且无时间」时有业务含义
    planId: uuid(),
    orderValue: integer(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("calendar_entry_user_date").on(t.userId, t.entryDate),
    index("calendar_entry_user_plan").on(t.userId, t.planId),
  ],
);
