/**
 * 文件作用:练习写路径 service(统一接口端点调用,Drizzle 写入封装);
 * 入参校验在契约切面完成,service 信任切面产出的合法入参。
 * 判定落定为单事务:进度行更新与错题记录写入原子提交,失败整事务回滚
 * (TR-01,AC-5 零残卷);判定结果以题库正确答案复核为准(BR-03)。
 */
import { and, eq } from "drizzle-orm";

import { ApiError, API_ERROR } from "@/config/error";
import type { BankQuestionView } from "@/feature/bank/validation";
import {
  AI_GRADING_FAILED,
  PRACTICE_ALREADY_JUDGED,
  PRACTICE_CHAPTER_EMPTY,
  PRACTICE_ROUND_COMPLETED,
} from "@/feature/practice/error";
import {
  isRoundComplete,
  judgeObjectiveAnswer,
} from "@/feature/practice/domain/judging";
import {
  deriveShortAnswerVerdict,
  normalizeGradingPoints,
} from "@/feature/practice/domain/grading";
import type { GradingPoint } from "@/feature/practice/domain/grading";
import { gradeShortAnswerViaAgent, listAgents } from "@/share/ai/agent-client";
import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import type { ModelConfigView } from "@/feature/model-config/validation";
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

/** 练习范围与完成检测为全题型口径(AXY-46 BR-02/BR-08:简答题以批改
 *  判定计入轮次,发起与完成检测均不按题型过滤)。 */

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
 *  无题拒绝(BR-09,空态由前端指引出题)。发起口径全题型(AXY-46 BR-02)。 */
export async function startPractice(
  userId: string,
  input: PracticeStartInput,
): Promise<PracticeProgressView> {
  const inChapter = and(
    eq(bankQuestion.userId, userId),
    eq(bankQuestion.subject, input.subject),
    eq(bankQuestion.chapter, input.chapter),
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
/** 作用:按账号与科目/章节取在库题目 ID 全集(完成检测口径,BR-10/11:
 *  跳过不算已答;全题型,简答题以批改判定计入——AXY-46 BR-08)。 */
async function readChapterQuestionIds(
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
  const bankQuestionIds = await readChapterQuestionIds(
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

/** 作用:提交简答批改(AXY-46)——题目守卫(属主/在库/简答题型统一
 *  NOT_FOUND,不泄露存在性)、轮守卫(已完成/重复批改拒绝)、模型配置
 *  解析(最新创建 agent 绑定,chat 域默认约定同款;清单/绑定缺失折算
 *  AI_GRADING_FAILED)、AI 批改调用(事务外,失败归一 AI_GRADING_FAILED
 *  零落定)、三值推导(domain 纯函数,不信任 python 判定标签)、单事务
 *  落定(进度 answered 追加 {questionId, result, points}、skipped 移除、
 *  partial/wrong 写错题记录含 keyPoints 快照/aiResult/missedKeyPoints)、
 *  完成检测(全题型,BR-08),回批改回执视图。 */
export async function gradeShortAnswer(
  userId: string,
  input: PracticeGradeInput,
  cookie: string,
): Promise<PracticeGradeResult> {
  // ① 题目守卫:属主 + 在库 + 简答题型(统一 NOT_FOUND,不泄露存在性)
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
  if (!question || question.questionType !== "short_answer") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  // ② 轮守卫:已完成轮拒;同题已判定拒(BR-06)
  const progress = await readProgressRow(userId, input.subject, input.chapter);
  if (progress && progress.status === "completed") {
    throw new ApiError(PRACTICE_ROUND_COMPLETED);
  }
  const answered = (progress?.answered ?? []) as PracticeAnsweredItemView[];
  if (answered.some((item) => item.questionId === input.questionId)) {
    throw new ApiError(PRACTICE_ALREADY_JUDGED);
  }
  // ③ 模型配置:最新创建 agent 绑定(chat 域默认约定同款);清单不可达
  //    或绑定缺失折算 AI_GRADING_FAILED(与 AC-5 同面呈现)
  let modelConfig: ModelConfigView | null = null;
  try {
    const agents = await listAgents(cookie);
    const latest = [...agents].sort((a, b) =>
      a.createdAt < b.createdAt ? 1 : -1,
    )[0];
    if (latest) {
      modelConfig = await getChatSessionModelConfig(latest.id);
    }
  } catch {
    modelConfig = null;
  }
  if (modelConfig === null) {
    throw new ApiError(AI_GRADING_FAILED);
  }
  // ④⑤ AI 批改(事务外,失败零落定)+ 三值推导(domain 纯函数);调用
  //    失败与输出不合规(含要点清空)统一归一 AI_GRADING_FAILED
  let points: GradingPoint[];
  let result: PracticeGradeResult["result"];
  try {
    const agentResult = await gradeShortAnswerViaAgent(
      {
        modelConfig: {
          providerType: modelConfig.providerType,
          credentialId: modelConfig.credentialId,
          model: modelConfig.model,
        },
        stem: question.stem,
        keyPoints: question.keyPoints ?? [],
        answer: input.answer,
      },
      cookie,
    );
    points = normalizeGradingPoints(agentResult.points);
    result = deriveShortAnswerVerdict(points);
  } catch {
    throw new ApiError(AI_GRADING_FAILED);
  }
  const nextAnswered: PracticeAnsweredItemView[] = [
    ...answered,
    { questionId: input.questionId, result, points },
  ];
  const skipped = ((progress?.skipped ?? []) as string[]).filter(
    (id) => id !== input.questionId,
  );
  const bankQuestionIds = await readChapterQuestionIds(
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
  // ⑥ 单事务落定(TR-01):进度行与错题记录原子提交,失败整事务回滚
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
    if (result !== "correct") {
      // partial/wrong 写错题(BR-04):keyPoints 快照取作答时点题目行,
      // aiResult 为三值判定,missedKeyPoints 取未答上要点文本
      await tx.insert(practiceWrongRecord).values({
        userId,
        questionId: question.id,
        questionType: question.questionType,
        stem: question.stem,
        options: question.options,
        answer: question.answer,
        userAnswer: input.answer,
        subject: question.subject,
        chapter: question.chapter,
        keyPoints: question.keyPoints,
        aiResult: result,
        missedKeyPoints: points
          .filter((point) => !point.answered)
          .map((point) => point.pointText),
      });
    }
  });
  return { questionId: input.questionId, result, points, status };
}
