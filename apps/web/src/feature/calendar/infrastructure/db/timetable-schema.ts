/**
 * 文件作用:课表课程表的 drizzle 表定义(AXY-63);请求/响应 wire 契约
 * 单一真源在 validation.ts。课程规则单行承载整门课程,课程日程按查询周
 * 由 domain/timetable.ts 实时换算,不落库。
 */
import {
  date,
  index,
  integer,
  snakeCase,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:课表课程规则表,一门课程一行;归属账号隔离,与 calendar_entry
 * 无外键、无写入交错(计划候选与 AI 日程工具不读取本表)。
 */
export const timetableCourse = pgTable(
  "timetable_course",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    title: text().notNull(),
    content: text(), // 具体内容(地点/老师等纯文本);可空
    weekday: integer().notNull(), // 1~7,周一为 1
    startTime: text().notNull(), // "HH:MM"
    endTime: text().notNull(), // "HH:MM",晚于 startTime
    startWeek: integer().notNull(), // 1~30
    endWeek: integer().notNull(), // 1~30,不早于 startWeek
    weekParity: text().notNull().default("all"), // all | odd | even
    firstWeekMonday: date({ mode: "string" }).notNull(), // 第 1 周周一
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("timetable_course_user").on(t.userId)],
);
