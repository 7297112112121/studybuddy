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
