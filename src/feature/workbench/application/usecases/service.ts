/**
 * 文件作用:工作台写路径 usecase(统一接口端点调用,Drizzle 写入封装)。
 */
import { db } from "@/config/db";
import { workbenchLayout } from "@/db/schema";
import type { WorkbenchLayoutInput } from "@/feature/workbench/validation";

/** 作用:按账号 upsert 当前有序卡片类型列表(整表覆盖,BR-03/BR-04)。 */
export async function saveWorkbenchLayout(
  userId: string,
  input: WorkbenchLayoutInput,
): Promise<void> {
  const now = new Date();
  await db
    .insert(workbenchLayout)
    .values({ userId, cards: input.cards, updatedAt: now })
    .onConflictDoUpdate({
      target: workbenchLayout.userId,
      set: { cards: input.cards, updatedAt: now },
    });
}
