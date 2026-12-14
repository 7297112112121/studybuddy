/**
 * 文件作用:交互运行用例(D-11 单入口统一通道)——运行发起、输入提交与
 * 覆盖式终止的写路径;发起做归属校验后携快照与元数据交桥接适配器,会话
 * 生命周期归桥接层;所有权比对以桥接回执属主为准(非名下会话归一未找到),
 * 已终止记录写入与滚动淘汰为运行记录写路径复用;落库失败原样上抛,由契约
 * 切面归一,业务层不转译。
 */
import { and, asc, eq, inArray } from "drizzle-orm";

import { ApiError, API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { classroomCode, classroomRunRecord } from "@/db/schema";
import {
  startInteractiveRun,
  submitInteractiveInput,
  terminateInteractiveSession,
} from "@/feature/classroom/infrastructure/interactive-bridge";
import {
  CLASSROOM_RUN_KEEP_COUNT,
  type ClassroomRunInput,
  type ClassroomRunInputMessage,
  type ClassroomRunStartView,
  type ClassroomRunTerminateInput,
  type ClassroomRunTerminateView,
} from "@/feature/classroom/validation";

/** 滚动淘汰:保留条数超出上限时,按创建序删最旧(终态写路径同源复用)。 */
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

/** 发起交互会话:归属校验后携内容快照与元数据发起,载荷为会话标识;桥接不可用折算技术失败兜底码。 */
export async function startInteractiveRunSession(
  userId: string,
  input: ClassroomRunInput,
): Promise<ClassroomRunStartView> {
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
  const started = await startInteractiveRun(
    { language: input.language, content: input.content },
    { meta: { ownerId: userId, codeId: input.codeId } },
  );
  if (!started.ok) {
    throw new ApiError(API_ERROR.SAVE_FAILED);
  }
  return { sessionId: started.sessionId };
}

/** 向名下交互会话提交输入:归属校验经桥接所有权语义,非名下会话归一未找到。 */
export async function submitInteractiveRun(
  userId: string,
  input: ClassroomRunInputMessage,
): Promise<void> {
  const submission = await submitInteractiveInput(input);
  if (!submission.ok || submission.ownerId !== userId) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 终止名下交互会话:进程终止后已终止记录落库并滚动淘汰,回填记录标识。 */
export async function terminateInteractiveRun(
  userId: string,
  input: ClassroomRunTerminateInput,
): Promise<ClassroomRunTerminateView> {
  const termination = await terminateInteractiveSession(input);
  if (!termination.ok || termination.ownerId !== userId) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const inserted = await db
    .insert(classroomRunRecord)
    .values({
      codeId: termination.codeId,
      language: termination.language,
      status: "terminated",
      stdout: null,
      stderr: null,
      durationMs: 0,
    })
    .returning({ id: classroomRunRecord.id });
  await evictOldestRuns(termination.codeId);
  return {
    runId: inserted[0].id,
    status: "terminated",
  };
}
