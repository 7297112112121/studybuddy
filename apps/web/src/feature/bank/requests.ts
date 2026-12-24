/**
 * 题库域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiBankQuestion } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  bankQuestionViewsSchema,
  bankTreeViewSchema,
  recommendedPracticeOrNullViewSchema,
  type BankQuestionView,
  type BankSubjectView,
  type RecommendedPracticeView,
} from "@/feature/bank/validation";

/** 读端点:题库分组索引(科目→章节两级,含各章题目数)。 */
export function fetchBankTree(): Promise<
  ApiResult<BankSubjectView[], ApiErrorCode>
> {
  return requestContractResult<BankSubjectView[]>(
    API_ROUTES.bankTree,
    undefined,
    bankTreeViewSchema,
  );
}

/** 读端点:按科目/章节读本人该章题目(追加序,先出的题在前)。 */
export function fetchBankQuestions(
  subject: string,
  chapter: string,
): Promise<ApiResult<BankQuestionView[], ApiErrorCode>> {
  return requestContractResult<BankQuestionView[]>(
    `${API_ROUTES.bankQuestions}?subject=${encodeURIComponent(subject)}&chapter=${encodeURIComponent(chapter)}`,
    undefined,
    bankQuestionViewsSchema,
  );
}

/** 写端点:清除单题(页面通道经 AlertDialog 二次确认后调用)。 */
export function deleteBankQuestion(questionId: string): Promise<ApiResult> {
  return requestContractResult(apiBankQuestion(questionId), {
    method: "DELETE",
  });
}

/** 读端点:最近新增题目所在科目/章节(推荐练习卡片数据源;题库为空返回 null)。 */
export function fetchRecommendedPractice(): Promise<
  ApiResult<RecommendedPracticeView | null, ApiErrorCode>
> {
  return requestContractResult<RecommendedPracticeView | null>(
    API_ROUTES.bankRecommended,
    undefined,
    recommendedPracticeOrNullViewSchema,
  );
}
