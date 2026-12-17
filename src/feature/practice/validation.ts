/**
 * 练习域校验单一真源:轮状态/判定结果取值域、科目章节范围入参(约束
 * 沿用题库同源上限)、判定提交与跳题入参、进度与判定结果的 wire 契约,
 * 及客户端响应复验组合。判定为确定性比对(BR-03),判定纯函数在 domain。
 */
import { z } from "zod";

import {
  BANK_CHAPTER_MAX,
  BANK_KEY_POINT_MAX,
  BANK_QUESTION_TYPES,
  BANK_SUBJECT_MAX,
} from "@/feature/bank/validation";

/** 轮状态取值域:进行中/已完成(5.3 状态机)。 */
export const PRACTICE_ROUND_STATUSES = ["in_progress", "completed"] as const;
export type PracticeRoundStatus = (typeof PRACTICE_ROUND_STATUSES)[number];

/** 判定结果取值域:对/错(客观题确定性比对)。 */
export const PRACTICE_JUDGE_RESULTS = ["correct", "wrong"] as const;
export type PracticeJudgeResult = (typeof PRACTICE_JUDGE_RESULTS)[number];

/** 批改判定取值域(主观题三值,D-04):答对/未答全/答错;旧二值为
 *  子集,进度条目向后兼容。 */
export const PRACTICE_GRADING_RESULTS = [
  "correct",
  "partial",
  "wrong",
] as const;
export type PracticeGradingResult = (typeof PRACTICE_GRADING_RESULTS)[number];

// 入参界限常量(工具入参描述、UI 展示与 schema 校验同源引用)
export const PRACTICE_QUESTION_ID_MAX = 64;
export const PRACTICE_USER_ANSWER_MAX = 500;
/** 简答作答上限(C-8 裁决,2026-12-17):主观作答文本字符数。 */
export const PRACTICE_SUBJECTIVE_ANSWER_MAX = 1000;
/** 批改点评文本上限(技术默认,建议,待确认)。 */
export const PRACTICE_GRADE_COMMENT_MAX = 500;

/** 科目/章节范围入参:练习以单章节为单位发起(A-2),约束沿用题库同源
 *  上限,错误文案复用题库同义键。 */
export const practiceScopeSchema = z.object({
  subject: z
    .string({ message: "bank.error.subjectRequired" })
    .min(1, { message: "bank.error.subjectRequired" })
    .max(BANK_SUBJECT_MAX, { message: "bank.error.subjectTooLong" }),
  chapter: z
    .string({ message: "bank.error.chapterRequired" })
    .min(1, { message: "bank.error.chapterRequired" })
    .max(BANK_CHAPTER_MAX, { message: "bank.error.chapterTooLong" }),
});

export type PracticeScopeInput = z.infer<typeof practiceScopeSchema>;

/** 进度读端点查询参数契约(同范围入参)。 */
export const practiceProgressQuerySchema = practiceScopeSchema;
export type PracticeProgressQuery = z.infer<typeof practiceProgressQuerySchema>;

/** 开始练习入参:开/续/重置进度行(BR-08/BR-09)。 */
export const practiceStartInputSchema = practiceScopeSchema;
export type PracticeStartInput = z.infer<typeof practiceStartInputSchema>;

/** 判定提交入参:范围 + 题目引用 + 学生作答(BR-03/BR-05,判定未返回
 *  时作答原样重试)。questionId 上限为技术默认值(建议,待确认)。 */
export const practiceAnswerInputSchema = practiceScopeSchema.extend({
  questionId: z
    .string({ message: "practice.error.questionIdRequired" })
    .min(1, { message: "practice.error.questionIdRequired" })
    .max(PRACTICE_QUESTION_ID_MAX, {
      message: "practice.error.questionIdInvalid",
    }),
  userAnswer: z
    .string({ message: "practice.error.userAnswerRequired" })
    .min(1, { message: "practice.error.userAnswerRequired" })
    .max(PRACTICE_USER_ANSWER_MAX, {
      message: "practice.error.userAnswerTooLong",
    }),
});
export type PracticeAnswerInput = z.infer<typeof practiceAnswerInputSchema>;

/** 跳题入参:范围 + 题目引用,跳过不判定不记录(BR-10)。 */
export const practiceSkipInputSchema = practiceScopeSchema.extend({
  questionId: z
    .string({ message: "practice.error.questionIdRequired" })
    .min(1, { message: "practice.error.questionIdRequired" })
    .max(PRACTICE_QUESTION_ID_MAX, {
      message: "practice.error.questionIdInvalid",
    }),
});
export type PracticeSkipInput = z.infer<typeof practiceSkipInputSchema>;

/** 逐题判定结果条目视图:主观条目 result 为三值并携带可选逐点点评
 *  (续作回显,AC-3);客观条目仍为对/错。 */
export const practiceAnsweredItemSchema = z.object({
  questionId: z.string(),
  result: z.enum(PRACTICE_GRADING_RESULTS),
  points: z.array(z.lazy(() => gradingPointViewSchema)).optional(),
});
export type PracticeAnsweredItemView = z.infer<
  typeof practiceAnsweredItemSchema
>;

/** 逐点点评条目视图(批改回执与进度回显共用):要点文本约束沿用题库
 *  要点界限,点评文本上限为本域契约常量。 */
export const gradingPointViewSchema = z.object({
  answered: z.boolean(),
  pointText: z
    .string()
    .min(1)
    .max(BANK_KEY_POINT_MAX, { message: "bank.error.keyPointTooLong" }),
  comment: z.string().max(PRACTICE_GRADE_COMMENT_MAX),
});
export type GradingPointView = z.infer<typeof gradingPointViewSchema>;

/** 简答批改提交入参:范围 + 题目引用 + 主观作答全文(C-8 上限;BR-05
 *  批改未返回时作答原样重试)。 */
export const practiceGradeInputSchema = practiceScopeSchema.extend({
  questionId: z
    .string({ message: "practice.error.questionIdRequired" })
    .min(1, { message: "practice.error.questionIdRequired" })
    .max(PRACTICE_QUESTION_ID_MAX, {
      message: "practice.error.questionIdInvalid",
    }),
  answer: z
    .string({ message: "practice.error.userAnswerRequired" })
    .min(1, { message: "practice.error.userAnswerRequired" })
    .max(PRACTICE_SUBJECTIVE_ANSWER_MAX, {
      message: "practice.error.userAnswerTooLong",
    }),
});
export type PracticeGradeInput = z.infer<typeof practiceGradeInputSchema>;

/** 批改回执视图:三值判定 + 逐点点评 + 轮状态(判定值由 Next 侧纯函数
 *  推导,不信任批改通道标签;partial/wrong 同步写入错题记录)。 */
export const practiceGradeResultSchema = z.object({
  questionId: z.string(),
  result: z.enum(PRACTICE_GRADING_RESULTS),
  points: z.array(gradingPointViewSchema),
  status: z.enum(PRACTICE_ROUND_STATUSES),
});
export type PracticeGradeResult = z.infer<typeof practiceGradeResultSchema>;

/** 进度视图:轮状态 + 已判定结果集 + 已跳过题目集(读端点成功载荷,
 *  客户端契约切面复验与服务端测试断言共用)。 */
export const practiceProgressViewSchema = z.object({
  status: z.enum(PRACTICE_ROUND_STATUSES),
  answered: z.array(practiceAnsweredItemSchema),
  skipped: z.array(z.string()),
});
export type PracticeProgressView = z.infer<typeof practiceProgressViewSchema>;

/** 进度可空视图:该章无进度记录时读端点载荷为 null(未开始态)。 */
export const practiceProgressOrNullViewSchema = z.union([
  practiceProgressViewSchema,
  z.null(),
]);

/** 判定结果视图:服务端复核判定 + 正确答案 + 轮状态(答错同步写入
 *  错题记录,回执不再单独区分)。 */
export const practiceAnswerResultSchema = z.object({
  questionId: z.string(),
  result: z.enum(PRACTICE_JUDGE_RESULTS),
  correctAnswer: z.string(),
  status: z.enum(PRACTICE_ROUND_STATUSES),
});
export type PracticeAnswerResult = z.infer<typeof practiceAnswerResultSchema>;

// ===== 错题本读面(AXY-47,纯读;单一数据源 practice_wrong_record 快照,D-03) =====

/** 错题清单分页大小(设计期定值,TR-03)。 */
export const PRACTICE_WRONG_PAGE_SIZE = 20;
/** 分页参数上限(技术默认,建议,待确认)。 */
export const PRACTICE_WRONG_PAGE_MAX = 10000;

/** 错题清单读端点查询参数契约:页码从 1 起。 */
export const practiceWrongBookQuerySchema = z.object({
  page: z.coerce
    .number({ message: "practice.error.pageInvalid" })
    .int({ message: "practice.error.pageInvalid" })
    .min(1, { message: "practice.error.pageInvalid" })
    .max(PRACTICE_WRONG_PAGE_MAX, { message: "practice.error.pageInvalid" }),
});
export type PracticeWrongBookQuery = z.infer<
  typeof practiceWrongBookQuerySchema
>;

/** 错题记录视图:全部为作答时点快照(BR-04,不回查题库);主观三列
 *  (keyPoints/aiResult/missedKeyPoints)可空,客观题为 null(BR-05 形态区分)。 */
export const practiceWrongRecordViewSchema = z.object({
  id: z.string(),
  questionType: z.enum(BANK_QUESTION_TYPES),
  stem: z.string(),
  options: z.array(z.string()).nullable(),
  keyPoints: z.array(z.string()).nullable(),
  aiResult: z.enum(PRACTICE_GRADING_RESULTS).nullable(),
  missedKeyPoints: z.array(z.string()).nullable(),
  answer: z.string(),
  userAnswer: z.string(),
  subject: z.string(),
  chapter: z.string(),
  createdAt: z.string(),
});
export type PracticeWrongRecordView = z.infer<
  typeof practiceWrongRecordViewSchema
>;

/** 错题清单视图:分页载荷,hasMore 驱动前端分页控件。 */
export const practiceWrongBookViewSchema = z.object({
  records: z.array(practiceWrongRecordViewSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  hasMore: z.boolean(),
});
export type PracticeWrongBookView = z.infer<typeof practiceWrongBookViewSchema>;

/** 章节错题分布条目:聚合键为章节文本(跨科目同名章节合并计数)。 */
export const practiceWrongStatsItemSchema = z.object({
  chapter: z.string(),
  count: z.number().int().min(1),
});
export type PracticeWrongStatsItem = z.infer<
  typeof practiceWrongStatsItemSchema
>;

/** 章节分布视图:计数降序,同计数按章节文本字典序稳定排序(BR-02/BR-03)。 */
export const practiceWrongStatsViewSchema = z.object({
  items: z.array(practiceWrongStatsItemSchema),
});
export type PracticeWrongStatsView = z.infer<
  typeof practiceWrongStatsViewSchema
>;
