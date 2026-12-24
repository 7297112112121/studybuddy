/**
 * 文件作用:题库域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import {
  index,
  jsonb,
  snakeCase,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/**
 * 作用:题目单表,唯一实体,无状态字段——入库即存在、清除即消失;
 * 选项与答案要点为数组文本,仅简答题(要点)与选择题(选项)必带。
 */
export const bankQuestion = pgTable(
  "bank_question",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    // 题型取值域(choice/true_false/short_answer)由域校验文件约束
    questionType: text().notNull(),
    stem: text().notNull(),
    // 选择题选项;判断/简答题为 null
    options: jsonb().$type<string[]>(),
    answer: text().notNull(),
    // 简答题答案要点;选择/判断题为 null
    keyPoints: jsonb().$type<string[]>(),
    subject: text().notNull(),
    chapter: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bank_question_user_subject_chapter").on(
      t.userId,
      t.subject,
      t.chapter,
    ),
  ],
);
