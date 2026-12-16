/**
 * 文件作用:课堂代码域写路径用例(统一接口端点调用,Drizzle ORM 封装)。
 * 新建受名称唯一约束兜底(唯一冲突归一域码);保存为按份覆盖写入,
 * 后写胜出;指针写校验归属。
 */
import { and, eq } from "drizzle-orm";

import { ApiError, API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { classroomCode, classroomRunRecord, classroomState } from "@/db/schema";
import {
  CLASSROOM_CODE_NAME_DUPLICATE,
  PG_UNIQUE_VIOLATION_CODE,
} from "@/feature/classroom/error";
import { assertClassroomDeleteConfirmed } from "@/feature/classroom/application/usecases/confirm";

import type {
  ClassroomCodeListItem,
  ClassroomCodeView,
  CreateClassroomCodeInput,
  RenameClassroomCodeInput,
  SaveClassroomCodeInput,
} from "@/feature/classroom/validation";

/** 名称唯一索引名(与 schema 表锁同源)。 */
const NAME_UNIQUE_INDEX = "classroom_code_user_name_unique";

/** 唯一约束冲突兜底:沿异常 cause 链找 sqlstate 23505 且命中名称唯一索引。 */
function isNameUniqueViolation(error: unknown): boolean {
  let cause: (Error & { code?: string; constraint_name?: string }) | undefined =
    error as Error | undefined;
  while (cause) {
    if (
      cause.code === PG_UNIQUE_VIOLATION_CODE &&
      cause.constraint_name === NAME_UNIQUE_INDEX
    ) {
      return true;
    }
    cause = cause.cause as typeof cause;
  }
  return false;
}

/** 按份视图 wire 映射:updatedAt 转 ISO 字符串。 */
function toCodeView(row: typeof classroomCode.$inferSelect): ClassroomCodeView {
  return {
    id: row.id,
    name: row.name,
    content: row.content,
    language: row.language,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 上次打开指针 upsert:每生一行,空指针即清除。 */
async function upsertLastOpened(
  userId: string,
  codeId: string | null,
): Promise<void> {
  const now = new Date();
  await db
    .insert(classroomState)
    .values({ userId, lastOpenedCodeId: codeId, updatedAt: now })
    .onConflictDoUpdate({
      target: classroomState.userId,
      set: { lastOpenedCodeId: codeId, updatedAt: now },
    });
}

/** 作用:新建课堂代码(空内容、默认语言 python);名称唯一冲突抛唯一冲突域码。 */
export async function createClassroomCode(
  userId: string,
  input: CreateClassroomCodeInput,
): Promise<ClassroomCodeView> {
  const existing = await db
    .select({ id: classroomCode.id })
    .from(classroomCode)
    .where(
      and(eq(classroomCode.userId, userId), eq(classroomCode.name, input.name)),
    )
    .limit(1);
  if (existing[0]) {
    throw new ApiError(CLASSROOM_CODE_NAME_DUPLICATE);
  }
  const now = new Date();
  try {
    const inserted = await db
      .insert(classroomCode)
      .values({
        userId,
        name: input.name,
        content: null,
        language: "python",
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return toCodeView(inserted[0]);
  } catch (error) {
    // 并发同名穿透入口校验时由库唯一约束兜底,归一同一域码
    if (isNameUniqueViolation(error)) {
      throw new ApiError(CLASSROOM_CODE_NAME_DUPLICATE);
    }
    throw error;
  }
}

/** 作用:按份覆盖保存(内容+语言同次写入);无行或非本人份归一未找到(NOT_FOUND)。 */
export async function saveClassroomCode(
  userId: string,
  codeId: string,
  input: SaveClassroomCodeInput,
): Promise<void> {
  const updated = await db
    .update(classroomCode)
    .set({
      content: input.content,
      language: input.language,
      updatedAt: new Date(),
    })
    .where(and(eq(classroomCode.id, codeId), eq(classroomCode.userId, userId)))
    .returning({ id: classroomCode.id });
  if (!updated[0]) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 作用:写入上次打开指针;空指针即清除;指向份不存在或非本人归一未找到(NOT_FOUND)。 */
export async function updateLastOpenedCode(
  userId: string,
  codeId: string | null,
): Promise<void> {
  if (codeId === null) {
    await upsertLastOpened(userId, null);
    return;
  }
  const owned = await db
    .select({ id: classroomCode.id })
    .from(classroomCode)
    .where(and(eq(classroomCode.id, codeId), eq(classroomCode.userId, userId)))
    .limit(1);
  if (!owned[0]) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  await upsertLastOpened(userId, codeId);
}

/**
 * 作用:重命名课堂代码(AI 通道,AXY-39 D-09);名称唯一冲突归一唯一冲突
 * 域码,未命中或非本人按未找到(NOT_FOUND)归一。设计骨架,实现归实现波次。
 */
/**
 * 作用:重命名课堂代码(AI 通道,AXY-39 D-09);名称唯一预检+库唯一约束
 * 兜底(唯一冲突归一域码);未命中或非本人按未找到(NOT_FOUND)归一。
 */
export async function renameClassroomCode(
  userId: string,
  codeId: string,
  input: RenameClassroomCodeInput,
): Promise<ClassroomCodeListItem> {
  // 名称唯一预检:与名下其他份(排除目标份自身)精确比较
  const existing = await db
    .select({ id: classroomCode.id })
    .from(classroomCode)
    .where(
      and(eq(classroomCode.userId, userId), eq(classroomCode.name, input.name)),
    )
    .limit(1);
  if (existing[0] && existing[0].id !== codeId) {
    throw new ApiError(CLASSROOM_CODE_NAME_DUPLICATE);
  }
  let updated: (typeof classroomCode.$inferSelect)[] = [];
  try {
    updated = await db
      .update(classroomCode)
      .set({ name: input.name, updatedAt: new Date() })
      .where(
        and(eq(classroomCode.id, codeId), eq(classroomCode.userId, userId)),
      )
      .returning();
  } catch (error) {
    // 库唯一约束兜底(并发新建/重命名穿透预检,TR-01 同款)
    if (isNameUniqueViolation(error)) {
      throw new ApiError(CLASSROOM_CODE_NAME_DUPLICATE);
    }
    throw error;
  }
  if (updated.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const row = updated[0]!;
  return {
    id: row.id,
    name: row.name,
    language: row.language,
    updatedAt: row.updatedAt.toISOString(),
  };
}

/**
 * 作用:删除课堂代码(AI 通道执行段,AXY-39):永不裸删(BR-5,确认标记
 * 未确认 CLASSROOM_CONFIRM_REQUIRED/缺失过期 CLASSROOM_CONFIRM_MISSING);
 * 事务内清上次打开指针+删运行记录+删代码(restrict FK 由本事务承载,
 * D-15 级联同事务无双态);未命中或非本人归一未找到(NOT_FOUND)且零写
 * 副作用(事务回滚)。
 */
export async function deleteClassroomCode(
  userId: string,
  codeId: string,
  confirmRequestId: string,
): Promise<null> {
  // 永不裸删:执行段必须携经确认的确认请求 id(BR-5/BR-6)
  await assertClassroomDeleteConfirmed(userId, confirmRequestId);
  await db.transaction(async (tx) => {
    await tx
      .delete(classroomRunRecord)
      .where(eq(classroomRunRecord.codeId, codeId));
    await tx
      .update(classroomState)
      .set({ lastOpenedCodeId: null, updatedAt: new Date() })
      .where(
        and(
          eq(classroomState.userId, userId),
          eq(classroomState.lastOpenedCodeId, codeId),
        ),
      );
    const deleted = await tx
      .delete(classroomCode)
      .where(
        and(eq(classroomCode.id, codeId), eq(classroomCode.userId, userId)),
      )
      .returning({ id: classroomCode.id });
    if (deleted.length === 0) {
      throw new ApiError(API_ERROR.NOT_FOUND);
    }
  });
  return null;
}
