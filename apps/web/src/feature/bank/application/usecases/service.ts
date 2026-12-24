/**
 * 文件作用:题库写路径 service(统一接口端点调用,Drizzle 写入封装);
 * 入参校验在契约切面完成,service 信任切面产出的合法入参。
 */
import { and, eq } from "drizzle-orm";

import { API_ERROR, ApiError } from "@/config/error";
import { db } from "@/config/db";
import { bankQuestion } from "@/db/schema";
import type { BankQuestionsCreateInput } from "@/feature/bank/validation";

/** 出题入库回执:本次入库题目数(出题工具组装变更事件与对话汇报消费)。 */
export type CreateQuestionsResult = { insertedCount: number };

/** 作用:整批原子入库:全部题目在单事务内落库,任一行失败即整体回滚
 *  (题库零残留);属主为入参账号;不覆盖不去重,同科目章节直接追加。 */
export async function createQuestions(
  userId: string,
  input: BankQuestionsCreateInput,
): Promise<CreateQuestionsResult> {
  const inserted = await db.transaction((tx) =>
    tx
      .insert(bankQuestion)
      .values(
        input.questions.map((question) => ({
          userId,
          questionType: question.type,
          stem: question.stem,
          options: question.options,
          answer: question.answer,
          keyPoints: question.keyPoints,
          subject: input.subject,
          chapter: input.chapter,
        })),
      )
      .returning({ id: bankQuestion.id }),
  );
  return { insertedCount: inserted.length };
}

/** 作用:单题清除,条件为 id 与账号同时匹配;题目不存在或不属于该账号
 *  时按未找到(NOT_FOUND)拒绝。 */
export async function deleteQuestion(
  userId: string,
  questionId: string,
): Promise<void> {
  const rows = await db
    .delete(bankQuestion)
    .where(
      and(eq(bankQuestion.id, questionId), eq(bankQuestion.userId, userId)),
    )
    .returning({ id: bankQuestion.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}
