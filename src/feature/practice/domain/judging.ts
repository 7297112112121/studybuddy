/**
 * 文件作用:练习判定纯函数(变异测试主对象)——客观题答案比对与轮完成
 * 检测;无 IO、无状态、无 React。判定语义为确定性比对(proposal D-06),
 * 以题库该题正确答案为准(BR-03)。
 */
import type { BankQuestionView } from "@/feature/bank/validation";
import type { PracticeJudgeResult } from "@/feature/practice/validation";

/** 判定客观题作答:选择题按所选选项文本与正确答案精确比对,判断题按
 *  对/错精确比对;简答题不属于本练习范围(BR-02,入口已拒绝)。 */
export function judgeObjectiveAnswer(
  question: Pick<BankQuestionView, "questionType" | "answer">,
  userAnswer: string,
): PracticeJudgeResult {
  // TODO(plan_and_implement): 按题型精确比对题库正确答案,返回 correct/wrong
  throw new Error("NOT_IMPLEMENTED");
}

/** 完成检测:在库全部题目均已判定(答过即算,跳过不算已答,BR-10/11)
 *  时本轮完成。answeredQuestionIds 允许含已删题目残留(去重后与在库集
 *  求交),bankQuestionIds 为当前在库题目 ID 全集。 */
export function isRoundComplete(
  answeredQuestionIds: readonly string[],
  bankQuestionIds: readonly string[],
): boolean {
  // TODO(plan_and_implement): 去重求交,交集大小 === 在库全集大小即完成
  throw new Error("NOT_IMPLEMENTED");
}
