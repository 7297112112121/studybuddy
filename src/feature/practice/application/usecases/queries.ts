/**
 * 文件作用:练习读路径 service(统一接口端点调用,Drizzle 查询封装);
 * 入参校验统一在契约切面完成,查询信任切面产出的合法入参,恒带账号条件。
 */
import { and, count, desc, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { practiceProgress, practiceWrongRecord } from "@/db/schema";
import {
  PRACTICE_WRONG_PAGE_SIZE,
  type PracticeProgressQuery,
  type PracticeProgressView,
  type PracticeWrongBookQuery,
  type PracticeWrongBookView,
  type PracticeWrongRecordView,
  type PracticeWrongStatsView,
} from "@/feature/practice/validation";

/** 作用:按账号与科目/章节读本人当前练习进度;无进度记录返回 null
 *  (未开始态,前端呈现开始入口)。进度行按业务唯一键单行存取(BR-08),
 *  读面不按「题目在库」过滤——在库过滤由客户端对题目清单消费时承担
 *  (BR-11),完成判定口径在写路径以在库题计算。 */
export async function loadProgress(
  userId: string,
  query: PracticeProgressQuery,
): Promise<PracticeProgressView | null> {
  const rows = await db
    .select({
      status: practiceProgress.status,
      answered: practiceProgress.answered,
      skipped: practiceProgress.skipped,
    })
    .from(practiceProgress)
    .where(
      and(
        eq(practiceProgress.userId, userId),
        eq(practiceProgress.subject, query.subject),
        eq(practiceProgress.chapter, query.chapter),
      ),
    );
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    status: row.status as PracticeProgressView["status"],
    answered: row.answered as PracticeProgressView["answered"],
    skipped: row.skipped as PracticeProgressView["skipped"],
  };
}

/** 作用:分页读本人错题清单(AXY-47,只读快照 BR-04,恒带账号条件
 *  BR-01);created_at 降序,快照字段原样返回不回查题库;hasMore 由
 *  offset+本页行数 与总数推导(E-5 越界页返回空清单)。 */
export async function listWrongRecords(
  userId: string,
  query: PracticeWrongBookQuery,
): Promise<PracticeWrongBookView> {
  const pageSize = PRACTICE_WRONG_PAGE_SIZE;
  const offset = (query.page - 1) * pageSize;
  const [totalRow] = await db
    .select({ value: count() })
    .from(practiceWrongRecord)
    .where(eq(practiceWrongRecord.userId, userId));
  const total = totalRow?.value ?? 0;
  const rows = await db
    .select({
      id: practiceWrongRecord.id,
      questionType: practiceWrongRecord.questionType,
      stem: practiceWrongRecord.stem,
      options: practiceWrongRecord.options,
      keyPoints: practiceWrongRecord.keyPoints,
      aiResult: practiceWrongRecord.aiResult,
      missedKeyPoints: practiceWrongRecord.missedKeyPoints,
      answer: practiceWrongRecord.answer,
      userAnswer: practiceWrongRecord.userAnswer,
      subject: practiceWrongRecord.subject,
      chapter: practiceWrongRecord.chapter,
      createdAt: practiceWrongRecord.createdAt,
    })
    .from(practiceWrongRecord)
    .where(eq(practiceWrongRecord.userId, userId))
    .orderBy(desc(practiceWrongRecord.createdAt))
    .limit(pageSize)
    .offset(offset);
  const records: PracticeWrongRecordView[] = rows.map((row) => ({
    id: row.id,
    questionType: row.questionType as PracticeWrongRecordView["questionType"],
    stem: row.stem,
    options: row.options,
    keyPoints: row.keyPoints,
    aiResult: row.aiResult as PracticeWrongRecordView["aiResult"],
    missedKeyPoints: row.missedKeyPoints,
    answer: row.answer,
    userAnswer: row.userAnswer,
    subject: row.subject,
    chapter: row.chapter,
    createdAt: row.createdAt.toISOString(),
  }));
  return {
    records,
    page: query.page,
    pageSize,
    total,
    hasMore: offset + records.length < total,
  };
}

/** 作用:按章节聚合本人错题计数(AXY-47;计数口径=答错次数逐次计数
 *  BR-02,排序=计数降序+同计数章节文本字典序稳定排序 BR-03);聚合键为
 *  章节文本,跨科目同名章节合并。稳定排序在 JS 侧以中文笔画序收口
 *  (Intl stroke collation,跨环境一致)——DB collation 与码点序对中文均
 *  与契约字典序不符,不可作为排序依赖。 */
const CHAPTER_COLLATOR = new Intl.Collator("zh-u-co-stroke");

export async function aggregateWrongByChapter(
  userId: string,
): Promise<PracticeWrongStatsView> {
  const rows = await db
    .select({
      chapter: practiceWrongRecord.chapter,
      value: count(),
    })
    .from(practiceWrongRecord)
    .where(eq(practiceWrongRecord.userId, userId))
    .groupBy(practiceWrongRecord.chapter);
  return {
    items: rows
      .map((row) => ({ chapter: row.chapter, count: row.value }))
      .sort(
        (a, b) =>
          b.count - a.count || CHAPTER_COLLATOR.compare(a.chapter, b.chapter),
      ),
  };
}
