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
import type { GradingBindingView } from "@/feature/agent-publish/validation";
import { getAgentModelConfig } from "@/feature/model-config/application/usecases/queries";
import type { ModelConfigView } from "@/feature/model-config/validation";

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
  // TODO(AXY-51): 实现归 plan_and_implement——readGradingBindingRow + 发布态推定 + getAgentModelConfig 装配
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:批改绑定视图读(AXY-51):绑定状态(失效运行时推定,不回写)
 *  + 全平台已发布可选清单(D-02,不分属主);agent 名称经管理端清单
 *  合并解析,已删 agent 名称不可解析(可选缺省)。 */
export async function readGradingBindingView(
  cookie: string,
): Promise<GradingBindingView> {
  // TODO(AXY-51): 实现归 plan_and_implement——adminListAgents + 发布态 + 绑定行合并投影
  throw new Error("NOT_IMPLEMENTED");
}

/** 作用:批改绑定写(AXY-51,BR-01/BR-02):目标须为全平台已发布 agent
 *  (违反回 GRADING_BINDING_TARGET_INVALID);单行 upsert 原子写(平台级
 *  单值,后到覆盖);pino 留痕(EV-01);成功回刷新后视图。 */
export async function setGradingBinding(input: {
  agentId: string;
  operatorId: string;
  cookie: string;
}): Promise<GradingBindingView> {
  // TODO(AXY-51): 实现归 plan_and_implement——BR-01 校验 + 单行 upsert + EV-01 留痕
  throw new Error("NOT_IMPLEMENTED");
}
