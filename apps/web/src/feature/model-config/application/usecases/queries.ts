/**
 * 模型配置域读路径的数据库查询(统一接口端点调用);入参校验统一在契约
 * 切面完成,查询信任切面产出的合法入参,产出形状对齐响应契约
 * (modelConfigViewSchema)。
 */
import { desc, eq } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";

import { db } from "@/config/db";
import { agentModelBinding, modelConfig, tool } from "@/db/schema";
import type { ModelConfigView } from "@/feature/model-config/validation";

type ModelConfigRow = InferSelectModel<typeof modelConfig>;

/** 作用:模型配置行 → 管理视图投影(密钥字段 credentialId/ownerId 不进
 *  视图;日期折 ISO 字符串)。 */
export function rowToView(row: ModelConfigRow): ModelConfigView {
  return {
    id: row.id,
    name: row.name,
    providerType: row.providerType,
    model: row.model,
    baseUrl: row.baseUrl,
    contextLimit: row.contextLimit,
    credentialId: row.credentialId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 作用:读平台模型配置清单(管理端列表用),更新时间降序。 */
export async function listModelConfigs(): Promise<ModelConfigView[]> {
  const rows = await db
    .select()
    .from(modelConfig)
    .orderBy(desc(modelConfig.updatedAt));
  return rows.map(rowToView);
}

/** 作用:读指定 agent 绑定的模型配置(会话创建装配用);未绑定回 null。 */
export async function getAgentModelConfig(
  agentId: string,
): Promise<ModelConfigView | null> {
  const rows = await db
    .select({ config: modelConfig })
    .from(agentModelBinding)
    .innerJoin(modelConfig, eq(agentModelBinding.modelConfigId, modelConfig.id))
    .where(eq(agentModelBinding.agentId, agentId))
    .limit(1);
  const row = rows[0];
  return row ? rowToView(row.config) : null;
}

/** 作用:会话创建的模型配置装配(AXY-31:唯一出口——agent 自身绑定);
    未绑定回 null。 */
export async function getChatSessionModelConfig(
  agentId: string,
): Promise<ModelConfigView | null> {
  return getAgentModelConfig(agentId);
}

/** 作用:读平台凭据引用清单(ownerId+credentialId,跨属主策略反查用),
 *  供 python 内部端点 /api/internal/platform-credentials 消费;并集
 *  模型配置与工具域已配置凭据引用并按 (ownerId, credentialId) 去重。 */
export async function listPlatformCredentialRefs(): Promise<
  { ownerId: string; credentialId: string }[]
> {
  const modelRows = await db
    .select({
      ownerId: modelConfig.ownerId,
      credentialId: modelConfig.credentialId,
    })
    .from(modelConfig);
  const toolRows = await db
    .select({
      ownerId: tool.ownerId,
      credentialId: tool.credentialId,
    })
    .from(tool);
  const seen = new Set<string>();
  const refs: { ownerId: string; credentialId: string }[] = [];
  for (const row of [...modelRows, ...toolRows]) {
    if (row.credentialId === null || row.credentialId === "") {
      continue;
    }
    const key = `${row.ownerId}\u0000${row.credentialId}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    refs.push({ ownerId: row.ownerId, credentialId: row.credentialId });
  }
  return refs;
}

/** 作用:读全部 agent→模型绑定行(admin agent 清单合并视图用)。 */
export async function listAgentModelBindings(): Promise<
  { agentId: string; modelConfigId: string }[]
> {
  return db
    .select({
      agentId: agentModelBinding.agentId,
      modelConfigId: agentModelBinding.modelConfigId,
    })
    .from(agentModelBinding);
}
