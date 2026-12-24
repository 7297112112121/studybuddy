/**
 * 文件作用:工作台读路径 usecase(统一接口端点调用,Drizzle 查询封装)。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { workbenchLayout } from "@/db/schema";
import {
  DEFAULT_WORKBENCH_CARDS,
  WORKBENCH_CARD_TYPES,
  type WorkbenchCardType,
  type WorkbenchLayoutView,
} from "@/feature/workbench/validation";

const CARD_TYPE_SET = new Set<string>(WORKBENCH_CARD_TYPES);

/** 作用:按账号读工作台摆放;无记录返回默认三卡列表,存量未知卡片类型
 *  读取时忽略(BR-01/BR-02)。 */
export async function loadWorkbenchLayout(
  userId: string,
): Promise<WorkbenchLayoutView> {
  const rows = await db
    .select({ cards: workbenchLayout.cards })
    .from(workbenchLayout)
    .where(eq(workbenchLayout.userId, userId))
    .limit(1);
  const row = rows[0];
  if (!row) {
    return { cards: [...DEFAULT_WORKBENCH_CARDS] };
  }
  return {
    cards: row.cards.filter((card) =>
      CARD_TYPE_SET.has(card),
    ) as WorkbenchCardType[],
  };
}
