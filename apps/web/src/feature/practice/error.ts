/**
 * 文件作用:练习域错误码——判定冲突、轮次终结与空章拒绝的契约化错误
 * 登记(域码+HTTP 状态映射同处登记,契约切面汇总引用)。
 */
import type { ApiErrorCode } from "@/config/error";

/** 同一轮内同一题判定成功后重复提交(BR-04,HTTP 409)。 */
export const PRACTICE_ALREADY_JUDGED = "PRACTICE_ALREADY_JUDGED";

/** 当前进度已终结(completed)后仍提交判定或跳题(BR-08,HTTP 409)。 */
export const PRACTICE_ROUND_COMPLETED = "PRACTICE_ROUND_COMPLETED";

/** 章节无题,不可发起练习(BR-09,HTTP 404)。 */
export const PRACTICE_CHAPTER_EMPTY = "PRACTICE_CHAPTER_EMPTY";

/** AI 批改未成功返回(超时/网络/输出不合规/模型配置缺失;BR-05 不落定,
 *  HTTP 503 下游依赖不可用)。 */
export const AI_GRADING_FAILED = "AI_GRADING_FAILED";

/** 练习域错误码全集:公共技术码 + 练习域码(客户端判别联合与切面共用)。 */
export type PracticeErrorCode =
  | ApiErrorCode
  | typeof PRACTICE_ALREADY_JUDGED
  | typeof PRACTICE_ROUND_COMPLETED
  | typeof PRACTICE_CHAPTER_EMPTY
  | typeof AI_GRADING_FAILED;

/** 练习域错误码 → HTTP 状态(仅传输语义),与域码同处登记。 */
export const PRACTICE_ERROR_STATUS: Record<
  | typeof PRACTICE_ALREADY_JUDGED
  | typeof PRACTICE_ROUND_COMPLETED
  | typeof PRACTICE_CHAPTER_EMPTY
  | typeof AI_GRADING_FAILED,
  number
> = {
  [PRACTICE_ALREADY_JUDGED]: 409,
  [PRACTICE_ROUND_COMPLETED]: 409,
  [PRACTICE_CHAPTER_EMPTY]: 404,
  [AI_GRADING_FAILED]: 503,
};
