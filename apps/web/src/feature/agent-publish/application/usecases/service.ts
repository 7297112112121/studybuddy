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
import {
  listAgentPublishStates,
  readGradingBindingRow,
} from "@/feature/agent-publish/application/usecases/queries";
import { AGENT_PUBLISH_ERROR } from "@/feature/agent-publish/error";
import type { GradingBindingView } from "@/feature/agent-publish/validation";
import { getAgentModelConfig } from "@/feature/model-config/application/usecases/queries";
import type { ModelConfigView } from "@/feature/model-config/validation";
import { GRADING_BINDING_ROW_ID, gradingBinding } from "@/db/schema";

/** 发布/取消发布指定 agent;agent 存在性经管理端清单校验,未命中
 *  归一缺失(AGENT_MISSING);发布前置校验模型绑定(BR-4,撤下不校验)。 */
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
  // BR-4 发布前置:未绑定模型的 agent 不可发布(开聊必需装配模型配置);
  // 撤下臂不做校验(缺绑定亦可撤)
  if (published) {
    const binding = await getAgentModelConfig(agentId);
    if (binding === null) {
      throw new ApiError(AI_ERROR.MODEL_MISSING);
    }
  }
  await db
    .insert(agentPublishState)
    .values({ agentId, published })
    .onConflictDoUpdate({
      target: agentPublishState.agentId,
      set: { published, updatedAt: new Date() },
    });
  logger.info({ operatorId, agentId, published }, "agent 发布状态变更");
}

/** 新建 agent 的发布状态初始化:显式插入未发布行(AXY-31:新建默认
 *  不可见,BR-2)。 */
export async function initAgentPublishState(agentId: string): Promise<void> {
  await db.insert(agentPublishState).values({ agentId, published: false });
}

/** 作用:设置 agent 长期记忆开关(AXY-57,BR-01):幂等 upsert
 *  memory_enabled(不动 published)并 pino 留痕(EV-01)。 */
export async function setAgentMemoryEnabled(
  agentId: string,
  enabled: boolean,
  operatorId: string,
): Promise<void> {
  await db
    .insert(agentPublishState)
    .values({ agentId, memoryEnabled: enabled })
    .onConflictDoUpdate({
      target: agentPublishState.agentId,
      set: { memoryEnabled: enabled, updatedAt: new Date() },
    });
  logger.info(
    { operatorId, agentId, memoryEnabled: enabled },
    "agent 记忆开关变更",
  );
}

/** 清理指定 agent 的发布状态行(agent 删除链挂接,防残留)。 */
export async function deleteAgentPublishState(agentId: string): Promise<void> {
  await db
    .delete(agentPublishState)
    .where(eq(agentPublishState.agentId, agentId));
}

/** 用户侧 agent 列表取数:python 清单与发布状态并行取,仅保留状态行
 *  存在且 published 为真的 agent(AXY-31 语义反转:缺行按未发布,
 *  默认不可见)。 */
export async function listVisibleAgents(
  cookie: string,
): Promise<AgentSummary[]> {
  const [agents, states] = await Promise.all([
    listAgents(cookie),
    listAgentPublishStates(),
  ]);
  const visibleAgentIds = new Set(
    states.filter((state) => state.published).map((state) => state.agentId),
  );
  return agents.filter((agent) => visibleAgentIds.has(agent.id));
}

/** 批改执行目标解析结果(AXY-51):bound=绑定有效 agent 且模型配置装配
 *  完成;unavailable=未绑定/绑定失效/模型未绑统一不可用面(D-04/C-3,
 *  调用侧归一 AI_GRADING_FAILED)。 */
export type GradingTargetResolution =
  | { state: "bound"; agentId: string; modelConfig: ModelConfigView }
  | { state: "unavailable" };

/** 作用:批改执行目标解析(AXY-51 绑定语义,proposal BR-03/BR-04):
 *  读绑定单行 → 失效推定(发布态真源)→ 装配绑定 agent 模型配置;
 *  任一环节不满足回 unavailable(不抛错,呈现语义归调用侧)。 */
export async function resolveGradingTarget(): Promise<GradingTargetResolution> {
  const row = await readGradingBindingRow();
  if (!row) {
    return { state: "unavailable" };
  }
  const states = await listAgentPublishStates();
  const published = states.some(
    (state) => state.agentId === row.agentId && state.published,
  );
  if (!published) {
    return { state: "unavailable" };
  }
  const modelConfig = await getAgentModelConfig(row.agentId);
  if (modelConfig === null) {
    return { state: "unavailable" };
  }
  return { state: "bound", agentId: row.agentId, modelConfig };
}

/** 作用:批改绑定视图读(AXY-51):绑定状态(失效运行时推定,不回写)
 *  + 全平台已发布可选清单(D-02,不分属主);agent 名称经管理端清单
 *  合并解析,已删 agent 名称不可解析(可选缺省)。 */
export async function readGradingBindingView(
  cookie: string,
): Promise<GradingBindingView> {
  const [agents, states, row] = await Promise.all([
    adminListAgents(cookie),
    listAgentPublishStates(),
    readGradingBindingRow(),
  ]);
  const publishedIds = new Set(
    states.filter((state) => state.published).map((state) => state.agentId),
  );
  const nameOf = new Map(agents.map((agent) => [agent.id, agent.name]));
  const options = agents
    .filter((agent) => publishedIds.has(agent.id))
    .map((agent) => ({ agentId: agent.id, agentName: agent.name }));
  if (!row) {
    return { binding: { state: "unbound" }, options };
  }
  if (!publishedIds.has(row.agentId)) {
    const agentName = nameOf.get(row.agentId);
    return {
      binding:
        agentName !== undefined
          ? { state: "invalid", agentId: row.agentId, agentName }
          : { state: "invalid", agentId: row.agentId },
      options,
    };
  }
  const agentName = nameOf.get(row.agentId);
  return {
    binding:
      agentName !== undefined
        ? { state: "bound", agentId: row.agentId, agentName }
        : { state: "bound", agentId: row.agentId },
    options,
  };
}

/** 作用:批改绑定写(AXY-51,BR-01/BR-02):目标须为全平台已发布 agent
 *  (违反回 GRADING_BINDING_TARGET_INVALID);单行 upsert 原子写(平台级
 *  单值,后到覆盖);pino 留痕(EV-01);成功回刷新后视图。 */
export async function setGradingBinding(input: {
  agentId: string;
  operatorId: string;
  cookie: string;
}): Promise<GradingBindingView> {
  const [agents, states] = await Promise.all([
    adminListAgents(input.cookie),
    listAgentPublishStates(),
  ]);
  const publishedIds = new Set(
    states.filter((state) => state.published).map((state) => state.agentId),
  );
  const exists = agents.some((agent) => agent.id === input.agentId);
  if (!exists || !publishedIds.has(input.agentId)) {
    throw new ApiError(AGENT_PUBLISH_ERROR.GRADING_BINDING_TARGET_INVALID);
  }
  await db
    .insert(gradingBinding)
    .values({
      id: GRADING_BINDING_ROW_ID,
      agentId: input.agentId,
      operatedBy: input.operatorId,
    })
    .onConflictDoUpdate({
      target: gradingBinding.id,
      set: {
        agentId: input.agentId,
        operatedBy: input.operatorId,
        updatedAt: new Date(),
      },
    });
  logger.info(
    { operatorId: input.operatorId, agentId: input.agentId },
    "批改业务绑定变更",
  );
  return readGradingBindingView(input.cookie);
}
