/**
 * 发布域写路径服务与用户侧可见清单:发布/取消发布唯一转换通道(upsert
 * 写入幂等,重复确认不产生二次效果)、创建链初始化(新建即未发布)、
 * agent 删除链残留清理、角色列表读取侧发布过滤;操作经 pino 留痕。
 */
import { eq } from "drizzle-orm";

import { adminListAgents, listAgents } from "@/share/ai/agent-client";
import type { AgentSummary } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { agentPublishState } from "@/db/schema";
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";

/** 发布/取消发布指定平台级角色;agent 存在性经管理端清单校验,未命中
 *  归一缺失(AGENT_MISSING)。 */
export async function setAgentPublishState(
  agentId: string,
  published: boolean,
  operatorId: string,
  cookie: string,
): Promise<void> {
  const agents = await adminListAgents(cookie);
  const exists = agents.some((agent) => agent.id === agentId);
  if (!exists) {
    throw new ApiError(AI_ERROR.AGENT_MISSING);
  }
  await db
    .insert(agentPublishState)
    .values({ agentId, published })
    .onConflictDoUpdate({
      target: agentPublishState.agentId,
      set: { published, updatedAt: new Date() },
    });
  logger.info({ operatorId, agentId, published }, "平台级角色发布状态变更");
}

/** 新建平台级角色的发布状态初始化:显式插入未发布行(缺行语义为已发布,
 *  是存量兜底通道,新建必须走本初始化保证默认不可见)。 */
export async function initAgentPublishState(agentId: string): Promise<void> {
  await db.insert(agentPublishState).values({ agentId, published: false });
}

/** 清理指定 agent 的发布状态行(agent 删除链挂接,防残留)。 */
export async function deleteAgentPublishState(agentId: string): Promise<void> {
  await db
    .delete(agentPublishState)
    .where(eq(agentPublishState.agentId, agentId));
}

/** 用户侧角色列表取数:python 清单与发布状态并行取,未发布(行存在且为
 *  false)过滤,缺行(存量)保留。 */
export async function listVisibleAgents(
  cookie: string,
): Promise<AgentSummary[]> {
  const [agents, states] = await Promise.all([
    listAgents(cookie),
    listAgentPublishStates(),
  ]);
  const hiddenAgentIds = new Set(
    states.filter((state) => !state.published).map((state) => state.agentId),
  );
  return agents.filter((agent) => !hiddenAgentIds.has(agent.id));
}
