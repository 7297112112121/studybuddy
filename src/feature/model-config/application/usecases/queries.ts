/**
 * 模型配置域读路径的数据库查询(统一接口端点调用);入参校验统一在契约
 * 切面完成,查询信任切面产出的合法入参,产出形状对齐响应契约
 * (modelConfigViewSchema)。
 */
import { desc, eq } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";

import { db } from "@/config/db";
import { agentModelBinding, modelConfig, userRole } from "@/db/schema";
import { getPositionModelConfig } from "@/feature/user-role/application/usecases/queries";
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

/** 作用:会话创建的模型配置装配分派——用户级角色取所属职位的绑定,
    其余(平台级角色)取 agent 自身绑定;两类均未绑定回 null。 */
export async function getChatSessionModelConfig(
  agentId: string,
): Promise<ModelConfigView | null> {
  const [role] = await db
    .select({ positionId: userRole.positionId })
    .from(userRole)
    .where(eq(userRole.agentId, agentId))
    .limit(1);
  if (role !== undefined) {
    return getPositionModelConfig(role.positionId);
  }
  return getAgentModelConfig(agentId);
}

/** 作用:读平台凭据引用清单(ownerId+credentialId,跨属主策略反查用),
 *  供 python 内部端点 /api/internal/platform-credentials 消费。 */
export async function listPlatformCredentialRefs(): Promise<
  { ownerId: string; credentialId: string }[]
> {
  return db
    .select({
      ownerId: modelConfig.ownerId,
      credentialId: modelConfig.credentialId,
    })
    .from(modelConfig);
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
