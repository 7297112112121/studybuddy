/**
 * 文件作用:课堂草稿域读路径 queries(统一接口端点调用,Drizzle ORM 封装)。
 * 空态语义:无行返回 null(空态判定锚记录不存在,与内容是否为空无关)。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { classroomDraft } from "@/db/schema";

import type { ClassroomDraftView } from "@/feature/classroom/validation";

/** 作用:按会话 user_id 读单行草稿;DB 异常向上抛,由端点归一流归一。 */
export async function getClassroomDraft(
  userId: string,
): Promise<ClassroomDraftView | null> {
  const rows = await db
    .select()
    .from(classroomDraft)
    .where(eq(classroomDraft.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return null;
  }
  return {
    content: row.content,
    language: row.language,
    updatedAt: row.updatedAt.toISOString(),
  };
}
