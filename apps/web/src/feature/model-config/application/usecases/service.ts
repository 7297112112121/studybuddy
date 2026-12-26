/**
 * 模型配置域写路径服务:框架凭据写链(密钥,属主=当前管理员会话)与
 * Next 模型配置行写的编排;绑定引用检查(删除阻止)在此收口。
 */
import { eq } from "drizzle-orm";

import {
  adminCreateCredential,
  adminDeleteCredential,
  adminListCredentials,
  adminUpdateCredential,
} from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { agentModelBinding, modelConfig } from "@/db/schema";
import type {
  ModelConfigCreateInput,
  ModelConfigUpdateInput,
} from "@/feature/model-config/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";
import { rowToView } from "@/feature/model-config/application/usecases/queries";

/** 作用:创建模型配置——名称唯一预检(重复归一输入无效)→ 框架凭据
 *  写入(admin 会话 cookie 透传)→ Next 模型配置行落库,回管理视图。 */
export async function createModelConfig(
  input: ModelConfigCreateInput,
  ownerId: string,
  cookie: string,
): Promise<ModelConfigView> {
  const duplicate = await db
    .select({ id: modelConfig.id })
    .from(modelConfig)
    .where(eq(modelConfig.name, input.name))
    .limit(1);
  if (duplicate.length > 0) {
    throw new ApiError(API_ERROR.INVALID_INPUT);
  }
  const created = await adminCreateCredential(
    {
      type: input.providerType,
      name: input.name,
      apiKey: input.apiKey,
      baseUrl: input.baseUrl,
    },
    cookie,
  );
  const [row] = await db
    .insert(modelConfig)
    .values({
      name: input.name,
      providerType: input.providerType,
      model: input.model,
      credentialId: created.id,
      ownerId,
      baseUrl: input.baseUrl ?? null,
      contextLimit: input.contextLimit ?? null,
    })
    .returning();
  return rowToView(row);
}

/** 作用:更新模型配置——行未命中归一缺失码;apiKey 留空 = 读旧凭据
 *  payload 补旧密钥(自有记录不掩码),全量 PATCH 框架后 Next 行同步
 *  更新,回管理视图。 */
export async function updateModelConfig(
  configId: string,
  input: ModelConfigUpdateInput,
  cookie: string,
): Promise<ModelConfigView> {
  const [row] = await db
    .select()
    .from(modelConfig)
    .where(eq(modelConfig.id, configId));
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  let apiKey = input.apiKey;
  if (apiKey === undefined || apiKey === "") {
    const credentials = await adminListCredentials(cookie);
    const own = credentials.find((entry) => entry.id === row.credentialId);
    const oldKey = own?.data.api_key;
    if (typeof oldKey !== "string" || oldKey === "") {
      throw new ApiError(API_ERROR.SAVE_FAILED);
    }
    apiKey = oldKey;
  }
  await adminUpdateCredential(
    row.credentialId,
    {
      type: input.providerType ?? row.providerType,
      name: input.name ?? row.name,
      apiKey,
      baseUrl: input.baseUrl ?? row.baseUrl ?? undefined,
    },
    cookie,
  );
  const [updated] = await db
    .update(modelConfig)
    .set({
      name: input.name ?? row.name,
      providerType: input.providerType ?? row.providerType,
      model: input.model ?? row.model,
      baseUrl: input.baseUrl ?? row.baseUrl,
      // 未提供保持旧值;显式 null = 清空(AC-8 清空可保存)
      contextLimit:
        input.contextLimit === undefined
          ? row.contextLimit
          : input.contextLimit,
      updatedAt: new Date(),
    })
    .where(eq(modelConfig.id, configId))
    .returning();
  return rowToView(updated);
}

/** 作用:删除模型配置——行未命中归一缺失码;存在 agent 绑定时阻止
 *  (业务裁决:MODEL_CONFIG_IN_USE);否则删框架凭据 + Next 行。 */
export async function deleteModelConfig(
  configId: string,
  cookie: string,
): Promise<void> {
  const [row] = await db
    .select()
    .from(modelConfig)
    .where(eq(modelConfig.id, configId));
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const bindings = await db
    .select({ agentId: agentModelBinding.agentId })
    .from(agentModelBinding)
    .where(eq(agentModelBinding.modelConfigId, configId))
    .limit(1);
  if (bindings.length > 0) {
    throw new ApiError(AI_ERROR.MODEL_CONFIG_IN_USE);
  }
  await adminDeleteCredential(row.credentialId, cookie);
  await db.delete(modelConfig).where(eq(modelConfig.id, configId));
}

/** 作用:写入/替换 agent→模型配置绑定(agent 保存必填模型,upsert)。 */
export async function upsertAgentModelBinding(
  agentId: string,
  modelConfigId: string,
): Promise<void> {
  await db
    .insert(agentModelBinding)
    .values({ agentId, modelConfigId })
    .onConflictDoUpdate({
      target: agentModelBinding.agentId,
      set: { modelConfigId },
    });
}

/** 作用:删除指定 agent 的绑定行(agent 删除时清 Next 侧残留)。 */
export async function deleteAgentModelBinding(agentId: string): Promise<void> {
  await db
    .delete(agentModelBinding)
    .where(eq(agentModelBinding.agentId, agentId));
}
