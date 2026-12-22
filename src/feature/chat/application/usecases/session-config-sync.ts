/**
 * 会话模型配置同步(AXY-62):发送前把会话配置快照收敛到 agent 当前绑定。
 * 一致零写入(AC-5);运行中被拒跳过不中断本轮(BR-02,AC-3);绑定缺失
 * 沿用 MODEL_MISSING 归一(BR-04,与创建路径唯一出口同源)。
 */
import { ApiError } from "@/config/error";

import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import { AI_ERROR } from "@/share/ai/error";

import {
  readSessionChatConfig,
  syncSessionChatConfig,
  type SessionModelTriple,
} from "@/share/ai/agent-client";

/** 同步结局:快照与绑定一致(零写入)/已刷新/运行中跳过(本轮用旧配置)。 */
export type SessionConfigSyncOutcome =
  "already-in-sync" | "synced" | "running-skipped";

/** 快照与当前绑定是否一致:三元组逐项相等即一致(纯函数)。 */
export function compareSessionConfig(
  current: SessionModelTriple,
  snapshot: SessionModelTriple,
): boolean {
  return (
    current.type === snapshot.type &&
    current.credentialId === snapshot.credentialId &&
    current.model === snapshot.model
  );
}

/** 发送前收敛:装配当前绑定→读快照→比对→不一致刷新(409 跳过)。 */
export async function ensureSessionModelConfig(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<SessionConfigSyncOutcome> {
  const modelConfig = await getChatSessionModelConfig(agentId);
  if (modelConfig === null) {
    throw new ApiError(AI_ERROR.MODEL_MISSING);
  }
  const current: SessionModelTriple = {
    type: modelConfig.providerType,
    credentialId: modelConfig.credentialId,
    model: modelConfig.model,
  };
  const snapshot = await readSessionChatConfig(agentId, sessionId, cookie);
  if (snapshot !== null && compareSessionConfig(current, snapshot)) {
    return "already-in-sync";
  }
  return syncSessionChatConfig(agentId, sessionId, current, cookie);
}
