/**
 * 文件作用:练习写路径 service(统一接口端点调用,Drizzle 写入封装);
 * 入参校验在契约切面完成,service 信任切面产出的合法入参。
 * 判定落定为单事务:进度行更新与错题记录写入原子提交,失败整事务回滚
 * (TR-01,AC-5 零残卷);判定结果以题库正确答案复核为准(BR-03)。
 */
import { and, eq, inArray } from "drizzle-orm";

import { ApiError, API_ERROR } from "@/config/error";
import { BANK_QUESTION_TYPES } from "@/feature/bank/validation";
import type { BankQuestionView } from "@/feature/bank/validation";
import {
  PRACTICE_ALREADY_JUDGED,
  PRACTICE_CHAPTER_EMPTY,
  PRACTICE_ROUND_COMPLETED,
} from "@/feature/practice/error";
import {
  isRoundComplete,
  judgeObjectiveAnswer,
} from "@/feature/practice/domain/judging";
import { db } from "@/config/db";
import {
  bankQuestion,
  practiceProgress,
  practiceWrongRecord,
} from "@/db/schema";
import type { PracticeAnswerInput } from "@/feature/practice/validation";
import type { PracticeAnsweredItemView } from "@/feature/practice/validation";
import type { PracticeGradeInput } from "@/feature/practice/validation";
import type { PracticeGradeResult } from "@/feature/practice/validation";
import type { PracticeProgressView } from "@/feature/practice/validation";
import type { PracticeSkipInput } from "@/feature/practice/validation";
import type { PracticeStartInput } from "@/feature/practice/validation";
import type { PracticeAnswerResult } from "@/feature/practice/validation";

/** 练习范围题型(客观题,简答题不计入,BR-02):题型真源为题库取值域,
 *  在库口径随题库取值域同步。 */
const OBJECTIVE_QUESTION_TYPES = BANK_QUESTION_TYPES.filter(
  (type) => type !== "short_answer",
);

/** 作用:按账号与科目/章节读单行进度(BR-08 业务唯一键)。 */
async function readProgressRow(
  userId: string,
  subject: string,
  chapter: string,
): Promise<Record<string, unknown> | undefined> {
  const rows = await db
    .select({
      id: practiceProgress.id,
      status: practiceProgress.status,
      answered: practiceProgress.answered,
      skipped: practiceProgress.skipped,
    })
    .from(practiceProgress)
    .where(
      and(
        eq(practiceProgress.userId, userId),
        eq(practiceProgress.subject, subject),
        eq(practiceProgress.chapter, chapter),
      ),
    );
  return rows[0];
}

/** 作用:进度行 → 进度视图映射(读/写路径共用)。 */
function toProgressView(row: Record<string, unknown>): PracticeProgressView {
  return {
    status: row.status as PracticeProgressView["status"],
    answered: row.answered as PracticeProgressView["answered"],
    skipped: row.skipped as PracticeProgressView["skipped"],
  };
}

/** 作用:开始练习——开/续/重置单行进度:无记录建行(进行中)、进行中
 *  原样返回(续作,AC-3)、已完成重置新一轮(BR-08,上轮不带入);章节
 *  无题拒绝(BR-09,空态由前端指引出题)。 */
export async function startPractice(
  userId: string,
  input: PracticeStartInput,
): Promise<PracticeProgressView> {
  const inChapter = and(
    eq(bankQuestion.userId, userId),
    eq(bankQuestion.subject, input.subject),
    eq(bankQuestion.chapter, input.chapter),
    inArray(bankQuestion.questionType, [...OBJECTIVE_QUESTION_TYPES]),
  );
  const bankRows = await db
    .select({ id: bankQuestion.id })
    .from(bankQuestion)
    .where(inChapter);
  if (bankRows.length === 0) {
    throw new ApiError(PRACTICE_CHAPTER_EMPTY);
  }
  const existing = await readProgressRow(userId, input.subject, input.chapter);
  if (existing) {
    if (existing.status === "in_progress") {
      return toProgressView(existing);
    }
    // 已完成轮重置新一轮(BR-08):上轮已答/跳过不带入(A-3)
    const reset = await db
      .update(practiceProgress)
      .set({
        status: "in_progress",
        answered: [],
        skipped: [],
        updatedAt: new Date(),
      })
      .where(eq(practiceProgress.id, existing.id as string))
      .returning();
    return toProgressView(reset[0]!);
  }
  // 并发首开唯一约束兜底(X-9):冲突方不落库,回读并发方写入行
  const inserted = await db
    .insert(practiceProgress)
    .values({
      userId,
      subject: input.subject,
      chapter: input.chapter,
      status: "in_progress",
      answered: [],
      skipped: [],
    })
    .onConflictDoNothing()
    .returning();
  if (inserted[0]) {
    return toProgressView(inserted[0]);
  }
  const raced = await readProgressRow(userId, input.subject, input.chapter);
  return toProgressView(raced!);
}

/** 作用:提交作答——服务端复核判定后单事务落定:进度行 answered 追加、
 *  skipped 移除该题,答错逐次写入错题记录(BR-06,含作答时点快照
 *  BR-07);完成检测通过后轮状态转 completed(EV-03)。重复提交同题
 *  拒绝(BR-04),已完成轮拒绝(PRACTICE_ROUND_COMPLETED),题目不在库
 *  拒绝(NOT_FOUND,BR-11 由读面过滤呈现)。 */
/** 作用:按账号与科目/章节取在库客观题 ID 全集(完成检测口径,BR-10/11:
 *  跳过不算已答,简答题不计入)。 */
async function readObjectiveQuestionIds(
  userId: string,
  subject: string,
  chapter: string,
): Promise<string[]> {
  const rows = await db
    .select({ id: bankQuestion.id })
    .from(bankQuestion)
    .where(
      and(
        eq(bankQuestion.userId, userId),
        eq(bankQuestion.subject, subject),
        eq(bankQuestion.chapter, chapter),
        inArray(bankQuestion.questionType, [...OBJECTIVE_QUESTION_TYPES]),
      ),
    );
  return rows.map((row) => row.id);
}

/** 作用:提交作答——服务端复核判定后单事务落定:进度行 answered 追加、
 *  skipped 移除该题,答错逐次写入错题记录(BR-06,含作答时点快照
 *  BR-07);完成检测通过后轮状态转 completed(EV-03)。重复提交同题
 *  拒绝(BR-04),已完成轮拒绝(PRACTICE_ROUND_COMPLETED),题目不在库
 *  拒绝(NOT_FOUND,BR-11 由读面过滤呈现)。无进度行视为进行中(设计
 *  调用链),写入时建行。并发语义为单行后写覆盖(D-08),无乐观锁。 */
export async function submitAnswer(
  userId: string,
  input: PracticeAnswerInput,
): Promise<PracticeAnswerResult> {
  const questionRows = await db
    .select()
    .from(bankQuestion)
    .where(
      and(
        eq(bankQuestion.id, input.questionId),
        eq(bankQuestion.userId, userId),
        eq(bankQuestion.subject, input.subject),
        eq(bankQuestion.chapter, input.chapter),
      ),
    );
  const question = questionRows[0];
  if (!question) {
    // 不在库/已删/越权引用统一 NOT_FOUND(BR-11,不泄露他人题库存在性)
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const result = judgeObjectiveAnswer(
    {
      questionType: question.questionType as BankQuestionView["questionType"],
      answer: question.answer,
    },
    input.userAnswer,
  );
  const progress = await readProgressRow(userId, input.subject, input.chapter);
  if (progress && progress.status === "completed") {
    throw new ApiError(PRACTICE_ROUND_COMPLETED);
  }
  const answered = (progress?.answered ?? []) as PracticeAnsweredItemView[];
  if (answered.some((item) => item.questionId === input.questionId)) {
    throw new ApiError(PRACTICE_ALREADY_JUDGED);
  }
  const nextAnswered: PracticeAnsweredItemView[] = [
    ...answered,
    { questionId: input.questionId, result },
  ];
  const skipped = ((progress?.skipped ?? []) as string[]).filter(
    (id) => id !== input.questionId,
  );
  const bankQuestionIds = await readObjectiveQuestionIds(
    userId,
    input.subject,
    input.chapter,
  );
  const status = isRoundComplete(
    nextAnswered.map((item) => item.questionId),
    bankQuestionIds,
  )
    ? "completed"
    : "in_progress";
  // 单事务落定(TR-01):进度行与错题记录原子提交,失败整事务回滚
  await db.transaction(async (tx) => {
    if (progress) {
      await tx
        .update(practiceProgress)
        .set({ status, answered: nextAnswered, skipped, updatedAt: new Date() })
        .where(eq(practiceProgress.id, progress.id as string));
    } else {
      await tx
        .insert(practiceProgress)
        .values({
          userId,
          subject: input.subject,
          chapter: input.chapter,
          status,
          answered: nextAnswered,
          skipped,
        })
        .onConflictDoNothing();
    }
    if (result === "wrong") {
      // 逐次记录不判重(BR-06),快照取作答时点题目行(BR-07)
      await tx.insert(practiceWrongRecord).values({
        userId,
        questionId: question.id,
        questionType: question.questionType,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        userAnswer: input.userAnswer,
        subject: question.subject,
        chapter: question.chapter,
      });
    }
  });
  return {
    questionId: input.questionId,
    result,
    correctAnswer: question.answer,
    status,
  };
}

/** 作用:跳题——进度行 skipped 追加(幂等:已跳过不重复追加),不判定
 *  不记录(BR-10);已完成轮拒绝;题目不在库拒绝。 */
/** 作用:跳题——进度行 skipped 追加(幂等:已跳过不重复追加),不判定
 *  不记录(BR-10);已完成轮拒绝;题目不在库拒绝。无进度行视为进行中,
 *  写入时建行。 */
export async function skipQuestion(
  userId: string,
  input: PracticeSkipInput,
): Promise<void> {
  const questionRows = await db
    .select({ id: bankQuestion.id })
    .from(bankQuestion)
    .where(
      and(
        eq(bankQuestion.id, input.questionId),
        eq(bankQuestion.userId, userId),
        eq(bankQuestion.subject, input.subject),
        eq(bankQuestion.chapter, input.chapter),
      ),
    );
  if (!questionRows[0]) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const progress = await readProgressRow(userId, input.subject, input.chapter);
  if (progress && progress.status === "completed") {
    throw new ApiError(PRACTICE_ROUND_COMPLETED);
  }
  const skipped = (progress?.skipped ?? []) as string[];
  const nextSkipped = skipped.includes(input.questionId)
    ? skipped
    : [...skipped, input.questionId];
  if (progress) {
    await db
      .update(practiceProgress)
      .set({ skipped: nextSkipped, updatedAt: new Date() })
      .where(eq(practiceProgress.id, progress.id as string));
  } else {
    await db
      .insert(practiceProgress)
      .values({
        userId,
        subject: input.subject,
        chapter: input.chapter,
        status: "in_progress",
        answered: [],
        skipped: nextSkipped,
      })
      .onConflictDoNothing();
  }
}

/** 作用:提交简答批改(AXY-46)——题目守卫(属主/在库/简答题型)、轮
 *  守卫(已完成/重复批改拒绝)、模型配置解析(getChatSessionModelConfig,
 *  最新创建 agent)、AI 批改调用(事务外,失败归 AI_GRADING_FAILED 零
 *  落定)、三值推导(domain 纯函数)、单事务落定(进度 answered 追加
 *  {questionId, result, points}、skipped 移除、partial/wrong 写错题记录
 *  含 keyPoints 快照/aiResult/missedKeyPoints)、完成检测(全题型,BR-08),
 *  回批改回执视图。签名与流程契约已定,见 implementation-design.md。
 *  TODO(AXY-46):实现用例主体(plan_and_implement)。
 */
export async function gradeShortAnswer(
  userId: string,
  input: PracticeGradeInput,
): Promise<PracticeGradeResult> {
  void userId;
  void input;
  throw new Error("NOT_IMPLEMENTED");
}
