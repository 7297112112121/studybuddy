/**
 * 预定义域写用例:实例化添加(两步事务式,BR-02 防重)与白名单换绑
 * (BR-03 唯一变更通道)。失败语义:防重冲突/目标缺失抛域契约码
 * (ApiError),框架创建失败回滚登记行后原样上抛交切面归一。
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

import { API_ERROR, ApiError } from "@/config/error";
import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { adminCreateAgent } from "@/share/ai/agent-client";
import { upsertAgentModelBinding } from "@/feature/model-config/application/usecases/service";
import { presetAgentRegistry } from "@/feature/preset-agent/infrastructure/db/preset-agent-schema";
import { parsePresetRegistry } from "@/feature/preset-agent/domain/preset-registry";
import { PRESET_ERROR } from "@/feature/preset-agent/error";
import type { PresetErrorCode } from "@/feature/preset-agent/error";

/** 添加回执。 */
export type PresetAddResult = { agentId: string };

/**
 * 实例化添加(两步事务式):①登记表 INSERT 唯一约束抢占
 * (presetId+userId,returning 空 = 冲突 → PRESET_ALREADY_ADDED,不触框架);
 * ②框架创建(定义文件快照内容,属主=当前管理员会话)成功后回填 agentId;
 * ②失败回滚删除①行后原样上抛(交切面归一,不留半生效登记行)。
 * 未知预定义标识(定义文件缺失/失效条目)→ PRESET_MISSING,不落库。
 */
export async function addPresetInstance(input: {
  presetId: string;
  userId: string;
  cookie: string;
}): Promise<PresetAddResult> {
  const { presets } = parsePresetRegistry();
  const definition = presets.find((p) => p.presetId === input.presetId);
  if (!definition) {
    throw new ApiError(PRESET_ERROR.PRESET_MISSING);
  }
  // 抢占先行:agentId 以占位空串落行,回填在创建成功后(非空唯一索引
  // 仍以完整行生效);returning 空 = 唯一约束撞线,防重归一(BR-02)
  const registryId = randomUUID();
  const claimed = await db
    .insert(presetAgentRegistry)
    .values({
      id: registryId,
      presetId: input.presetId,
      userId: input.userId,
      agentId: "",
    })
    .onConflictDoNothing()
    .returning({ id: presetAgentRegistry.id });
  if (claimed.length === 0) {
    throw new ApiError(PRESET_ERROR.PRESET_ALREADY_ADDED);
  }
  try {
    const created = await adminCreateAgent(
      {
        name: definition.name,
        systemPrompt: definition.systemPrompt,
        chatConfig: definition.chatConfig,
      },
      input.cookie,
    );
    await db
      .update(presetAgentRegistry)
      .set({ agentId: created.id })
      .where(eq(presetAgentRegistry.id, registryId));
    logger.info(
      { presetId: input.presetId, agentId: created.id, userId: input.userId },
      "预定义 agent 实例化添加",
    );
    return { agentId: created.id };
  } catch (error) {
    // 回滚登记行,释放防重占位;原样上抛不掩盖框架故障语义
    await db
      .delete(presetAgentRegistry)
      .where(eq(presetAgentRegistry.id, registryId));
    throw error;
  }
}

/**
 * 白名单换绑(BR-03 唯一变更通道):登记表校验(目标在册 → 否则
 * PRESET_NOT_INSTANCE;属主=当前管理员 → 否则公共码 FORBIDDEN)→
 * model-config 域既有绑定写逻辑更新绑定表(契约零改动)。
 */
export async function updatePresetAgentModelBinding(input: {
  agentId: string;
  modelConfigId: string;
  userId: string;
}): Promise<void> {
  const rows = await db
    .select()
    .from(presetAgentRegistry)
    .where(eq(presetAgentRegistry.agentId, input.agentId));
  const row = rows[0];
  if (!row) {
    throw new ApiError(PRESET_ERROR.PRESET_NOT_INSTANCE);
  }
  if (row.userId !== input.userId) {
    throw new ApiError(API_ERROR.FORBIDDEN);
  }
  await upsertAgentModelBinding(input.agentId, input.modelConfigId);
  logger.info(
    { agentId: input.agentId, modelConfigId: input.modelConfigId },
    "预定义 agent 模型绑定换绑",
  );
}

/** 删除清理臂:按框架 agent id 删登记行,释放防重允许重加(BR-05);幂等。 */
export async function deletePresetRegistryByAgent(
  agentId: string,
): Promise<void> {
  await db
    .delete(presetAgentRegistry)
    .where(eq(presetAgentRegistry.agentId, agentId));
}

/** 域码再导出:service 抛错方与端点壳同源引用。 */
export type { PresetErrorCode };
