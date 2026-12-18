/**
 * 预定义域读用例:定义文件清单 × 来源登记表(当前管理员在册行)合并
 * 出 added/agentId 视图(BR-02 已添加判定真源);登记表 agentId 索引与
 * 预定义身份判定供 admin 侧清单合并与 PATCH 防御臂复用。读失败语义交
 * 契约切面。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { parsePresetRegistry } from "@/feature/preset-agent/domain/preset-registry";
import { presetAgentRegistry } from "@/feature/preset-agent/infrastructure/db/preset-agent-schema";
import type { PresetAgentView } from "@/feature/preset-agent/validation";

/** 预定义清单合并读:文件清单(校验剔除后,BR-06)× 登记表在册行,
 *  保文件定义顺序;added/agentId 以登记表为真源。 */
export async function listPresetAgents(
  userId: string,
): Promise<PresetAgentView[]> {
  const { presets } = parsePresetRegistry();
  const rows = await db
    .select()
    .from(presetAgentRegistry)
    .where(eq(presetAgentRegistry.userId, userId));
  const rowByPresetId = new Map(rows.map((row) => [row.presetId, row]));
  return presets.map((definition) => {
    const row = rowByPresetId.get(definition.presetId);
    return {
      presetId: definition.presetId,
      name: definition.name,
      description: definition.description,
      // 配置展示字段随视图透出(添加确认弹窗呈现;未配置即缺省)
      ...(definition.systemPrompt !== undefined
        ? { systemPrompt: definition.systemPrompt }
        : {}),
      ...(definition.chatConfig !== undefined
        ? { chatConfig: definition.chatConfig }
        : {}),
      added: row !== undefined,
      ...(row ? { agentId: row.agentId } : {}),
    };
  });
}

/** 登记表 agentId 索引:admin 清单合并 isPreset 标记用(T7)。 */
export async function listPresetRegistryAgentIds(): Promise<string[]> {
  const rows = await db
    .select({ agentId: presetAgentRegistry.agentId })
    .from(presetAgentRegistry);
  return rows.map((row) => row.agentId);
}

/** 防御臂判定(T6):agentId 在来源登记表即预定义实例
 *  (BR-03 双保险前半,整表单 PATCH 通道据此拒绝)。 */
export async function isPresetInstance(agentId: string): Promise<boolean> {
  const rows = await db
    .select({ id: presetAgentRegistry.id })
    .from(presetAgentRegistry)
    .where(eq(presetAgentRegistry.agentId, agentId));
  return rows.length > 0;
}
