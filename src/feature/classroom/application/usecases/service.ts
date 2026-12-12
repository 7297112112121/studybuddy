/**
 * 文件作用:课堂草稿域写路径 service(统一接口端点调用,Drizzle ORM 封装)。
 * 保存语义(BR-03):内容+语言同次原子覆盖写入,后写胜出,无版本历史;
 * user_id 主键冲突即覆盖(onConflictDoUpdate),首存并发收敛单行。
 */
import { db } from "@/config/db";
import { classroomDraft } from "@/db/schema";

import type { ClassroomDraftInput } from "@/feature/classroom/validation";

/** 作用:UPSERT 覆盖保存当前学生的单一草稿;DB 异常向上抛,由端点归一流归一。 */
export async function saveClassroomDraft(
  userId: string,
  input: ClassroomDraftInput,
): Promise<void> {
  const now = new Date();
  await db
    .insert(classroomDraft)
    .values({
      userId,
      content: input.content,
      language: input.language,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: classroomDraft.userId,
      set: {
        content: input.content,
        language: input.language,
        updatedAt: now,
      },
    });
}
