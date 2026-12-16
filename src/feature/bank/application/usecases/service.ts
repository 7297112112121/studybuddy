/**
 * 文件作用:题库写路径 service(统一接口端点调用,Drizzle 写入封装)。
 * 空壳:签名定型,实现归编码阶段(先红后绿)。
 */
import type { BankQuestionsCreateInput } from "@/feature/bank/validation";

/** 出题入库回执:本次入库题目数(AI 工具组装变更事件与对话汇报消费)。 */
export type CreateQuestionsResult = { insertedCount: number };

/** 作用:整批原子入库:校验通过的全部题目要么全部落库要么零落库(单
 *  事务),属主为入参账号;不覆盖不去重,同科目章节直接追加。 */
export async function createQuestions(
  userId: string,
  input: BankQuestionsCreateInput,
): Promise<CreateQuestionsResult> {
  // TODO: 单事务整批 insert + returning 计数
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:单题清除,条件为 id 与账号同时匹配;题目不存在或不属于该账号
 *  时按未找到(NOT_FOUND)拒绝。 */
export async function deleteQuestion(
  userId: string,
  questionId: string,
): Promise<void> {
  // TODO: 单行 delete + 未找到抛契约化错误
  throw new Error("NOT_IMPLEMENTED");
}
