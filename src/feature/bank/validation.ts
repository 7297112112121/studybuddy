/**
 * 题库域校验单一真源:题型取值域、整批界限常量与题目入参判定(题型×必带
 * 字段交叉约束),出题入库端点入参、清单读端点查询参数与题目/分组视图的
 * wire 契约,及客户端响应复验组合。科目与章节为自由文本,入库前由 AI
 * 规范化写法(规范化规则属出题工具入参描述,不在本文件)。
 */
import { z } from "zod";

/** 题型取值域:选择/判断/简答。 */
export const BANK_QUESTION_TYPES = [
  "choice",
  "true_false",
  "short_answer",
] as const;
export type BankQuestionType = (typeof BANK_QUESTION_TYPES)[number];

/** 判断题答案取值域。 */
export const TRUE_FALSE_ANSWERS = ["对", "错"] as const;

// 单次出题整批界限:单批题目数上限与各字段长度上限(工具入参描述、
// UI 展示与 schema 校验同源引用,改一处全链生效)
export const MAX_BANK_QUESTIONS_PER_BATCH = 50;
export const BANK_SUBJECT_MAX = 50;
export const BANK_CHAPTER_MAX = 50;
export const BANK_STEM_MAX = 500;
export const BANK_OPTION_MAX = 200;
export const BANK_OPTIONS_MIN_COUNT = 2;
export const BANK_OPTIONS_MAX_COUNT = 8;
export const BANK_ANSWER_MAX = 500;
export const BANK_KEY_POINT_MAX = 200;
export const BANK_KEY_POINTS_MAX_COUNT = 10;

/** 单题入参:题型与必带字段的交叉约束在 refine 中表达——选择题必须带
 *  完整选项且正确答案必须命中选项之一;判断题答案限对/错;简答题必须
 *  带答案要点。 */
export const bankQuestionInputSchema = z
  .object({
    type: z.enum(BANK_QUESTION_TYPES, {
      message: "bank.error.invalidType",
    }),
    stem: z
      .string()
      .min(1, { message: "bank.error.stemRequired" })
      .max(BANK_STEM_MAX, { message: "bank.error.stemTooLong" }),
    options: z
      .array(
        z
          .string()
          .min(1, { message: "bank.error.optionRequired" })
          .max(BANK_OPTION_MAX, { message: "bank.error.optionTooLong" }),
      )
      .max(BANK_OPTIONS_MAX_COUNT, { message: "bank.error.optionsTooMany" })
      .nullable(),
    answer: z
      .string()
      .min(1, { message: "bank.error.answerRequired" })
      .max(BANK_ANSWER_MAX, { message: "bank.error.answerTooLong" }),
    keyPoints: z
      .array(
        z
          .string()
          .min(1, { message: "bank.error.keyPointRequired" })
          .max(BANK_KEY_POINT_MAX, { message: "bank.error.keyPointTooLong" }),
      )
      .max(BANK_KEY_POINTS_MAX_COUNT, {
        message: "bank.error.keyPointsTooMany",
      })
      .nullable(),
  })
  .refine(
    (question) =>
      question.type !== "choice" ||
      (question.options !== null &&
        question.options.length >= BANK_OPTIONS_MIN_COUNT),
    { path: ["options"], message: "bank.error.optionsRequired" },
  )
  .refine(
    (question) =>
      question.type !== "choice" ||
      question.options === null ||
      question.options.includes(question.answer),
    { path: ["answer"], message: "bank.error.answerNotInOptions" },
  )
  .refine(
    (question) =>
      question.type !== "true_false" ||
      (TRUE_FALSE_ANSWERS as readonly string[]).includes(question.answer),
    { path: ["answer"], message: "bank.error.invalidTrueFalseAnswer" },
  )
  .refine(
    (question) =>
      question.type !== "short_answer" ||
      (question.keyPoints !== null && question.keyPoints.length >= 1),
    { path: ["keyPoints"], message: "bank.error.keyPointsRequired" },
  );

export type BankQuestionInput = z.infer<typeof bankQuestionInputSchema>;

/** 出题入库入参:科目/章节 + 整批题目(1~50 题,整批原子入库)。 */
export const bankQuestionsCreateInputSchema = z.object({
  subject: z
    .string({ message: "bank.error.subjectRequired" })
    .min(1, { message: "bank.error.subjectRequired" })
    .max(BANK_SUBJECT_MAX, { message: "bank.error.subjectTooLong" }),
  chapter: z
    .string({ message: "bank.error.chapterRequired" })
    .min(1, { message: "bank.error.chapterRequired" })
    .max(BANK_CHAPTER_MAX, { message: "bank.error.chapterTooLong" }),
  questions: z
    .array(bankQuestionInputSchema)
    .min(1, { message: "bank.error.emptyBatch" })
    .max(MAX_BANK_QUESTIONS_PER_BATCH, { message: "bank.error.batchTooLarge" }),
});

export type BankQuestionsCreateInput = z.infer<
  typeof bankQuestionsCreateInputSchema
>;

/** 章节题目查询参数契约:科目与章节均必填。 */
export const bankQuestionsQuerySchema = z.object({
  subject: z
    .string({ message: "bank.error.subjectRequired" })
    .min(1, { message: "bank.error.subjectRequired" }),
  chapter: z
    .string({ message: "bank.error.chapterRequired" })
    .min(1, { message: "bank.error.chapterRequired" }),
});

export type BankQuestionsQuery = z.infer<typeof bankQuestionsQuerySchema>;

/** 题目视图:读端点成功载荷形状,客户端契约切面复验与服务端测试断言
 *  共用;只描述 wire 现状,不复用请求侧字段规则,避免历史数据被读路径
 *  误杀。 */
export const bankQuestionViewSchema = z.object({
  id: z.string(),
  questionType: z.enum(BANK_QUESTION_TYPES),
  stem: z.string(),
  options: z.array(z.string()).nullable(),
  answer: z.string(),
  keyPoints: z.array(z.string()).nullable(),
  subject: z.string(),
  chapter: z.string(),
});

export type BankQuestionView = z.infer<typeof bankQuestionViewSchema>;

/** 章节题目集合响应复验组合。 */
export const bankQuestionViewsSchema = z.array(bankQuestionViewSchema);

/** 章节分组视图:章节名 + 该章题目数。 */
export const bankChapterViewSchema = z.object({
  chapter: z.string(),
  count: z.number().int(),
});

export type BankChapterView = z.infer<typeof bankChapterViewSchema>;

/** 科目分组视图:科目名 + 章节分组集合(章节按名称升序)。 */
export const bankSubjectViewSchema = z.object({
  subject: z.string(),
  chapters: z.array(bankChapterViewSchema),
});

export type BankSubjectView = z.infer<typeof bankSubjectViewSchema>;

/** 题库分组索引响应复验组合。 */
export const bankTreeViewSchema = z.array(bankSubjectViewSchema);

/** 推荐练习视图:最近新增题目所在科目与章节;题库为空时为 null。 */
export const recommendedPracticeViewSchema = z.object({
  subject: z.string(),
  chapter: z.string(),
});

export type RecommendedPracticeView = z.infer<
  typeof recommendedPracticeViewSchema
>;

/** 推荐练习读响应复验组合(题库为空返回 null)。 */
export const recommendedPracticeOrNullViewSchema =
  recommendedPracticeViewSchema.nullable();
