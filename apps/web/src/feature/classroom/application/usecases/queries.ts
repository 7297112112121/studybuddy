/**
 * 文件作用:课堂代码域读路径用例(统一接口端点调用,Drizzle ORM 封装)。
 * 列表视图携带上次打开指针;按份读以会话用户作用域,越界归一未找到(NOT_FOUND)。
 */
import { and, asc, eq } from "drizzle-orm";

import { ApiError, API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { classroomCode, classroomState } from "@/db/schema";

import type {
  ClassroomCodeListView,
  ClassroomCodeView,
} from "@/feature/classroom/validation";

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

/** 作用:读名下全部课堂代码(创建序)与上次打开指针;DB 异常向上抛,由端点归一流归一。 */
export async function listClassroomCodes(
  userId: string,
): Promise<ClassroomCodeListView> {
  const rows = await db
    .select()
    .from(classroomCode)
    .where(eq(classroomCode.userId, userId))
    .orderBy(asc(classroomCode.createdAt));
  const states = await db
    .select()
    .from(classroomState)
    .where(eq(classroomState.userId, userId))
    .limit(1);
  const pointer = states[0]?.lastOpenedCodeId;
  return {
    items: rows.map((row) => ({
      id: row.id,
      name: row.name,
      language: row.language,
      updatedAt: row.updatedAt.toISOString(),
    })),
    // 指针失效(指向不存在份)按无指针返回,恢复回落由客户端承担
    lastOpenedCodeId:
      pointer && rows.some((row) => row.id === pointer) ? pointer : null,
  };
}

/** 作用:按会话用户与代码 id 读单份视图;无行或非本人份归一未找到(NOT_FOUND)。 */
export async function getClassroomCode(
  userId: string,
  codeId: string,
): Promise<ClassroomCodeView> {
  const rows = await db
    .select()
    .from(classroomCode)
    .where(and(eq(classroomCode.id, codeId), eq(classroomCode.userId, userId)))
    .limit(1);
  const row = rows[0];
  if (!row) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  return toCodeView(row);
}
