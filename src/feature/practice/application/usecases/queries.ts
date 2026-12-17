/**
 * 文件作用:练习读路径 service(统一接口端点调用,Drizzle 查询封装);
 * 入参校验统一在契约切面完成,查询信任切面产出的合法入参,恒带账号条件。
 */
import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { practiceProgress } from "@/db/schema";
import type {
  PracticeProgressQuery,
  PracticeProgressView,
  PracticeWrongBookQuery,
  PracticeWrongBookView,
  PracticeWrongStatsView,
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
 *  BR-01);created_at 降序,快照字段原样返回不回查题库。实现归
 *  plan_and_implement。 */
export async function listWrongRecords(
  userId: string,
  query: PracticeWrongBookQuery,
): Promise<PracticeWrongBookView> {
  void userId;
  void query;
  // TODO(AXY-47): plan_and_implement 实现——practice_wrong_record 按
  // user_id 过滤,created_at 降序,limit PRACTICE_WRONG_PAGE_SIZE +
  // offset((page-1)*大小),并行 count 总数与 hasMore 推导。
  throw new Error("NotImplemented");
}

/** 作用:按章节聚合本人错题计数(AXY-47;计数口径=答错次数逐次计数
 *  BR-02,排序=计数降序+同计数章节文本字典序稳定排序 BR-03);聚合键为
 *  章节文本,跨科目同名章节合并。实现归 plan_and_implement。 */
export async function aggregateWrongByChapter(
  userId: string,
): Promise<PracticeWrongStatsView> {
  void userId;
  // TODO(AXY-47): plan_and_implement 实现——groupBy(chapter) + count,
  // orderBy(count 降序, chapter 升序)。
  throw new Error("NotImplemented");
}
