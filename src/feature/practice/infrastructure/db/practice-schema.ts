/**
 * 文件作用:练习域的 drizzle 表定义;请求/响应 wire 契约单一真源在 validation.ts。
 */
import {
  index,
  jsonb,
  snakeCase,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** 逐题判定结果条目(进度行内嵌):题目引用 + 判定结果(BR-03)。 */
export type PracticeAnsweredItem = {
  questionId: string;
  result: string;
};

/**
 * 作用:练习进度单行表,账号+科目+章节业务唯一(单行后写覆盖,D-08);
 * 轮状态(in_progress/completed)取值域由域校验文件约束;answered 为
 * 逐题判定结果集,skipped 为跳过题目 ID 集(BR-10);进度不随题目清除
 * 物理清洗,读面按「题目在库」过滤呈现(BR-11)。
 */
export const practiceProgress = pgTable(
  "practice_progress",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    subject: text().notNull(),
    chapter: text().notNull(),
    status: text().notNull(),
    answered: jsonb().$type<PracticeAnsweredItem[]>().notNull(),
    skipped: jsonb().$type<string[]>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("practice_progress_scope_unique").on(t.userId, t.subject, t.chapter),
  ],
);

/**
 * 作用:错题记录单表,逐次追加不去重不合并(BR-06);题目字段为作答
 * 时点快照(题型/题干/选项/正确答案冗余),题目清除不影响既有记录
 * (BR-07);科目章节冗余承载 AXY-47 分布聚合。
 */
export const practiceWrongRecord = pgTable(
  "practice_wrong_record",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text().notNull(),
    questionId: uuid().notNull(),
    questionType: text().notNull(),
    stem: text().notNull(),
    // 选择题选项快照;判断题为 null
    options: jsonb().$type<string[]>(),
    // 简答题作答时点答案要点快照;客观题为 null(BR-10 快照承载)
    keyPoints: jsonb().$type<string[]>(),
    // AI 批改判定结果(partial/wrong);客观题为 null
    aiResult: text(),
    // AI 批改未答上的要点集合;客观题为 null
    missedKeyPoints: jsonb().$type<string[]>(),
    answer: text().notNull(),
    userAnswer: text().notNull(),
    subject: text().notNull(),
    chapter: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("practice_wrong_record_user_subject_chapter").on(
      t.userId,
      t.subject,
      t.chapter,
    ),
  ],
);
