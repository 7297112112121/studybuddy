/**
 * 题库域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供 store 读/写编排调用;空壳——签名定型,实现归编码阶段(先红后绿)。
 */
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type {
  BankQuestionView,
  BankSubjectView,
} from "@/feature/bank/validation";

/** 读端点:题库分组索引(科目→章节两级,含各章题目数)。 */
export function fetchBankTree(): Promise<
  ApiResult<BankSubjectView[], ApiErrorCode>
> {
  // TODO: requestContractResult(API_ROUTES.bankTree, undefined, bankTreeViewSchema)
  throw new Error("NOT_IMPLEMENTED");
}

/** 读端点:按科目/章节读本人该章题目(追加序,先出的题在前)。 */
export function fetchBankQuestions(
  subject: string,
  chapter: string,
): Promise<ApiResult<BankQuestionView[], ApiErrorCode>> {
  // TODO: requestContractResult(带 subject/chapter 查询参数, bankQuestionViewsSchema)
  throw new Error("NOT_IMPLEMENTED");
}

/** 写端点:清除单题(页面通道经 AlertDialog 二次确认后调用)。 */
export function deleteBankQuestion(questionId: string): Promise<ApiResult> {
  // TODO: requestContractResult(apiBankQuestion(questionId), { method: "DELETE" })
  throw new Error("NOT_IMPLEMENTED");
}
