/**
 * 投送域读路径查询(AXY-32 实现):规则清单读取与视图投影(投影函数
 * 与写路径服务同源)。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { dispatchRule } from "@/db/schema";
import { rowToDispatchRuleView } from "@/feature/dispatch/application/usecases/service";
import type { DispatchRuleView } from "@/feature/dispatch/validation";

/** 读指定 agent 的投送规则清单(管理页区段取数用)。 */
export async function listDispatchRules(
  agentId: string,
): Promise<DispatchRuleView[]> {
  const rows = await db
    .select()
    .from(dispatchRule)
    .where(eq(dispatchRule.agentId, agentId));
  return rows.map(rowToDispatchRuleView);
}
