/**
 * 平台级 agent 引导配置域读路径查询;缺行即未配置(默认被动应答)。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { agentGuidanceConfig } from "@/db/schema";

/** 引导配置视图:开头提示词仅开关启用时有值。 */
export type AgentGuidanceView = {
  proactiveOnboarding: boolean;
  openingPrompt: string | null;
};

/** 读指定 agent 的引导配置;缺行回 null(未配置,默认被动应答)。 */
export async function getAgentGuidance(
  agentId: string,
): Promise<AgentGuidanceView | null> {
  const [row] = await db
    .select()
    .from(agentGuidanceConfig)
    .where(eq(agentGuidanceConfig.agentId, agentId))
    .limit(1);
  if (row === undefined) {
    return null;
  }
  return {
    proactiveOnboarding: row.proactiveOnboarding,
    openingPrompt: row.openingPrompt,
  };
}
