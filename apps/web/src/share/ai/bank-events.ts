/**
 * 出题 AI 写链路的 CUSTOM 事件契约:python 出题工具开始执行时发
 * quiz_started(对话内「出题中」提示),写成功后发 quiz_changed(变更
 * 通知,消费为题库整域重取),失败时发 quiz_failed(对话内未完成提示)。
 * 载荷为最小集,字段保持 wire 原形;chat-stream 将三者映射为 UI data
 * part,均为 transient(不入消息历史,仅 onData 消费)。
 */
import { z } from "zod";

/** 会话事件流 CUSTOM 事件名。 */
export const QUIZ_STARTED_EVENT = "quiz_started";
export const QUIZ_CHANGED_EVENT = "quiz_changed";
export const QUIZ_FAILED_EVENT = "quiz_failed";

/** UI data part 类型(AI SDK UI message stream 线上词汇,data- 前缀)。 */
export const QUIZ_STARTED_PART = "data-quiz-started";
export const QUIZ_CHANGED_PART = "data-quiz-changed";
export const QUIZ_FAILED_PART = "data-quiz-failed";

/** 出题开始载荷(最小集:目标科目与章节)。 */
export const quizStartedDataSchema = z.object({
  subject: z.string().min(1),
  chapter: z.string().min(1),
});
export type QuizStartedData = z.infer<typeof quizStartedDataSchema>;

/** 出题完成载荷(变更摘要最小集:科目/章节 + 入库数量)。 */
export const quizChangedDataSchema = z.object({
  subject: z.string().min(1),
  chapter: z.string().min(1),
  count: z.number().int().min(1),
});
export type QuizChangedData = z.infer<typeof quizChangedDataSchema>;

/** 出题未完成载荷(最小集:失败原因,取统一接口错误码)。 */
export const quizFailedDataSchema = z.object({
  reason: z.string().min(1),
});
export type QuizFailedData = z.infer<typeof quizFailedDataSchema>;
