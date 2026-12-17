/**
 * 练习域校验单一真源:轮状态/判定结果取值域、科目章节范围入参(约束
 * 沿用题库同源上限)、判定提交与跳题入参、进度与判定结果的 wire 契约,
 * 及客户端响应复验组合。判定为确定性比对(BR-03),判定纯函数在 domain。
 */
import { z } from "zod";

import {
  BANK_CHAPTER_MAX,
  BANK_SUBJECT_MAX,
} from "@/feature/bank/validation";

/** 轮状态取值域:进行中/已完成(5.3 状态机)。 */
export const PRACTICE_ROUND_STATUSES = [
  "in_progress",
  "completed",
] as const;
export type PracticeRoundStatus = (typeof PRACTICE_ROUND_STATUSES)[number];

/** 判定结果取值域:对/错。 */
export const PRACTICE_JUDGE_RESULTS = ["correct", "wrong"] as const;
export type PracticeJudgeResult = (typeof PRACTICE_JUDGE_RESULTS)[number];

// 入参界限常量(工具入参描述、UI 展示与 schema 校验同源引用)
export const PRACTICE_QUESTION_ID_MAX = 64;
export const PRACTICE_USER_ANSWER_MAX = 500;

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

/** 逐题判定结果条目视图。 */
export const practiceAnsweredItemSchema = z.object({
  questionId: z.string(),
  result: z.enum(PRACTICE_JUDGE_RESULTS),
});
export type PracticeAnsweredItemView = z.infer<
  typeof practiceAnsweredItemSchema
>;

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
