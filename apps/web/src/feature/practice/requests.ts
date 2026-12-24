/**
 * 练习域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 * 题目读面复用题库域 fetchBankQuestions(含答案,设计 D-07),不在本域
 * 重复封装。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES } from "@/config/routes";
import type { ApiResult } from "@/config/error";
import type { PracticeErrorCode } from "@/feature/practice/error";
import {
  practiceAnswerResultSchema,
  practiceGradeResultSchema,
  practiceProgressOrNullViewSchema,
  practiceProgressViewSchema,
  practiceWrongBookViewSchema,
  practiceWrongStatsViewSchema,
  type PracticeAnswerInput,
  type PracticeAnswerResult,
  type PracticeGradeInput,
  type PracticeGradeResult,
  type PracticeProgressView,
  type PracticeScopeInput,
  type PracticeSkipInput,
  type PracticeWrongBookView,
  type PracticeWrongStatsView,
} from "@/feature/practice/validation";

/** 读端点:按科目/章节读本人当前练习进度(无记录为 null,未开始态)。 */
export function fetchPracticeProgress(
  subject: string,
  chapter: string,
): Promise<ApiResult<PracticeProgressView | null, PracticeErrorCode>> {
  return requestContractResult<PracticeProgressView | null>(
    `${API_ROUTES.practiceProgress}?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(chapter)}`,
    undefined,
    practiceProgressOrNullViewSchema,
  );
}

/** 写端点:开始练习(开/续/重置单行进度),成功载荷为进度视图。 */
export function startPractice(
  scope: PracticeScopeInput,
): Promise<ApiResult<PracticeProgressView, PracticeErrorCode>> {
  return requestContractResult<PracticeProgressView>(
    API_ROUTES.practiceStart,
    { method: "POST", body: JSON.stringify(scope) },
    practiceProgressViewSchema,
  );
}

/** 写端点:提交作答(服务端复核判定+单事务落定),成功载荷为判定结果。 */
export function submitPracticeAnswer(
  input: PracticeAnswerInput,
): Promise<ApiResult<PracticeAnswerResult, PracticeErrorCode>> {
  return requestContractResult<PracticeAnswerResult>(
    API_ROUTES.practiceAnswer,
    { method: "POST", body: JSON.stringify(input) },
    practiceAnswerResultSchema,
  );
}

/** 写端点:跳题(skipped 追加),成功无载荷。 */
export function skipPracticeQuestion(
  input: PracticeSkipInput,
): Promise<ApiResult<undefined, PracticeErrorCode>> {
  return requestContractResult(API_ROUTES.practiceSkip, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** 写端点:提交简答批改(AI 批改+三值落定),成功载荷为批改回执视图;
 *  批改失败归 AI_GRADING_FAILED(503,BR-05 不落定)。 */
export function gradeShortAnswer(
  input: PracticeGradeInput,
): Promise<ApiResult<PracticeGradeResult, PracticeErrorCode>> {
  return requestContractResult<PracticeGradeResult>(
    API_ROUTES.practiceGrade,
    { method: "POST", body: JSON.stringify(input) },
    practiceGradeResultSchema,
  );
}

/** 读端点:分页读本人错题清单(AXY-47,只读快照,BR-01/BR-04)。 */
export function fetchWrongRecords(
  page: number,
): Promise<ApiResult<PracticeWrongBookView, PracticeErrorCode>> {
  return requestContractResult<PracticeWrongBookView>(
    `${API_ROUTES.practiceWrongRecords}?page=${page}`,
    undefined,
    practiceWrongBookViewSchema,
  );
}

/** 读端点:读本人按章节错题分布(计数降序稳定排序,BR-02/BR-03)。 */
export function fetchWrongStats(): Promise<
  ApiResult<PracticeWrongStatsView, PracticeErrorCode>
> {
  return requestContractResult<PracticeWrongStatsView>(
    API_ROUTES.practiceWrongStats,
    undefined,
    practiceWrongStatsViewSchema,
  );
}
