/**
 * 文件作用:课堂代码运行写路径用例——归属校验(越界归一未找到)、执行发起
 * (内容快照原样交适配器)、终态记录写入与滚动淘汰(保留条数超出上限删最
 * 旧);落库失败原样上抛,由契约切面归一,业务层不转译。
 */
import { and, asc, eq, inArray } from "drizzle-orm";

import { ApiError, API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { classroomCode, classroomRunRecord } from "@/db/schema";
import { executeOnPiston } from "@/feature/classroom/infrastructure/piston-client";
import {
  CLASSROOM_RUN_KEEP_COUNT,
  CLASSROOM_RUN_OUTPUT_MAX,
  type ClassroomRunInput,
  type ClassroomRunView,
} from "@/feature/classroom/validation";

/** 输出截断:超上限部分截去,呈现侧以长度标注截断。 */
function truncateOutput(value: string | null): string | null {
  return value === null ? null : value.slice(0, CLASSROOM_RUN_OUTPUT_MAX);
}

/** 滚动淘汰:保留条数超出上限时,按创建序删最旧。 */
async function evictOldestRuns(codeId: string): Promise<void> {
  const rows = await db
    .select({ id: classroomRunRecord.id })
    .from(classroomRunRecord)
    .where(eq(classroomRunRecord.codeId, codeId))
    .orderBy(asc(classroomRunRecord.createdAt));
  const excess = rows.length - CLASSROOM_RUN_KEEP_COUNT;
  if (excess <= 0) {
    return;
  }
  const staleIds = rows.slice(0, excess).map((row) => row.id);
  await db
    .delete(classroomRunRecord)
    .where(inArray(classroomRunRecord.id, staleIds));
}

/**
 * 运行选中份内容快照:归属校验后发起执行,终态一次写入(追加型,不再修
 * 改)并按保留条数滚动淘汰最旧。
 */
export async function runClassroomCode(
  userId: string,
  input: ClassroomRunInput,
): Promise<ClassroomRunView> {
  const owned = await db
    .select({ id: classroomCode.id })
    .from(classroomCode)
    .where(
      and(eq(classroomCode.id, input.codeId), eq(classroomCode.userId, userId)),
    )
    .limit(1);
  if (!owned[0]) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }

  const outcome = await executeOnPiston({
    language: input.language,
    content: input.content,
  });
  const stdout = truncateOutput(outcome.stdout);
  const stderr = truncateOutput(outcome.stderr);
  const truncated =
    (outcome.stdout?.length ?? 0) > CLASSROOM_RUN_OUTPUT_MAX ||
    (outcome.stderr?.length ?? 0) > CLASSROOM_RUN_OUTPUT_MAX;

  const inserted = await db
    .insert(classroomRunRecord)
    .values({
      codeId: input.codeId,
      language: input.language,
      status: outcome.status,
      stdout,
      stderr,
      durationMs: outcome.durationMs,
    })
    .returning({ id: classroomRunRecord.id });
  await evictOldestRuns(input.codeId);

  return {
    runId: inserted[0].id,
    status: outcome.status,
    stdout,
    stderr,
    durationMs: outcome.durationMs,
    truncated,
    message: outcome.message,
  };
}
