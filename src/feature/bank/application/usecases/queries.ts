/**
 * 文件作用:题库读路径 service(统一接口端点调用,Drizzle 查询封装);
 * 入参校验统一在契约切面完成,查询信任切面产出的合法入参,恒带账号条件。
 */
import { and, asc, desc, eq, sql } from "drizzle-orm";

import { db } from "@/config/db";
import { bankQuestion } from "@/db/schema";
import type {
  BankQuestionView,
  BankSubjectView,
  RecommendedPracticeView,
} from "@/feature/bank/validation";

/** 作用:按账号读题库分组索引(科目→章节两级,含各章题目数,科目与
 *  章节均按名称升序),供侧树导航消费。 */
export async function loadBankTree(userId: string): Promise<BankSubjectView[]> {
  const rows = await db
    .select({
      subject: bankQuestion.subject,
      chapter: bankQuestion.chapter,
      count: sql<number>`count(*)`.mapWith(Number),
    })
    .from(bankQuestion)
    .where(eq(bankQuestion.userId, userId))
    .groupBy(bankQuestion.subject, bankQuestion.chapter)
    .orderBy(asc(bankQuestion.subject), asc(bankQuestion.chapter));

  const tree: BankSubjectView[] = [];
  for (const row of rows) {
    const subjectView = tree.find((s) => s.subject === row.subject);
    if (subjectView) {
      subjectView.chapters.push({ chapter: row.chapter, count: row.count });
    } else {
      tree.push({
        subject: row.subject,
        chapters: [{ chapter: row.chapter, count: row.count }],
      });
    }
  }
  return tree;
}

/** 作用:按账号与科目/章节读该章题目,排序为入库时间升序(追加语义:
 *  先出的题在前)。 */
export async function listChapterQuestions(
  userId: string,
  subject: string,
  chapter: string,
): Promise<BankQuestionView[]> {
  const rows = await db
    .select({
      id: bankQuestion.id,
      questionType: bankQuestion.questionType,
      stem: bankQuestion.stem,
      options: bankQuestion.options,
      answer: bankQuestion.answer,
      keyPoints: bankQuestion.keyPoints,
      subject: bankQuestion.subject,
      chapter: bankQuestion.chapter,
    })
    .from(bankQuestion)
    .where(
      and(
        eq(bankQuestion.userId, userId),
        eq(bankQuestion.subject, subject),
        eq(bankQuestion.chapter, chapter),
      ),
    )
    .orderBy(asc(bankQuestion.createdAt), asc(bankQuestion.id));
  return rows.map((row) => ({
    ...row,
    questionType: row.questionType as BankQuestionView["questionType"],
  }));
}

/** 作用:按账号取最近新增题目所在科目/章节(BR-07);时间并列按科目、
 *  章节名升序取首个,题库为空返回 null。 */
export async function loadRecommendedPractice(
  userId: string,
): Promise<RecommendedPracticeView | null> {
  const rows = await db
    .select({
      subject: bankQuestion.subject,
      chapter: bankQuestion.chapter,
    })
    .from(bankQuestion)
    .where(eq(bankQuestion.userId, userId))
    .orderBy(
      desc(bankQuestion.createdAt),
      asc(bankQuestion.subject),
      asc(bankQuestion.chapter),
    )
    .limit(1);
  const row = rows[0];
  return row === undefined
    ? null
    : { subject: row.subject, chapter: row.chapter };
}
