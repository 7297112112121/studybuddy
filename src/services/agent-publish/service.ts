/**
 * 发布域写路径服务与用户侧可见清单:发布/取消发布唯一转换通道(upsert
 * 写入幂等,重复确认不产生二次效果)、创建链初始化(新建即未发布)、
 * agent 删除链残留清理、角色列表读取侧发布过滤;操作经 pino 留痕。
 */
import type { AgentSummary } from "@/ai/agent-client";

/** 发布/取消发布指定平台级角色;agent 存在性经管理端清单校验,未命中
 *  归一缺失(AGENT_MISSING)。 */
export async function setAgentPublishState(
  agentId: string,
  published: boolean,
  operatorId: string,
  cookie: string,
): Promise<void> {
  throw new Error(
    `TODO 待实现:存在性校验(管理端清单 ${cookie})→ upsert 发布行(${agentId} → ${published})→ 留痕(${operatorId})`,
  );
}

/** 新建平台级角色的发布状态初始化:显式插入未发布行(缺行语义为已发布,
 *  是存量兜底通道,新建必须走本初始化保证默认不可见)。 */
export async function initAgentPublishState(agentId: string): Promise<void> {
  throw new Error(`TODO 待实现:插入未发布行(${agentId} → false)`);
}

/** 清理指定 agent 的发布状态行(agent 删除链挂接,防残留)。 */
export async function deleteAgentPublishState(agentId: string): Promise<void> {
  throw new Error(`TODO 待实现:按 agentId 删发布行(${agentId})`);
}

/** 用户侧角色列表取数:python 清单与发布状态并行取,未发布(行存在且为
 *  false)过滤,缺行(存量)保留。 */
export async function listVisibleAgents(
  cookie: string,
): Promise<AgentSummary[]> {
  throw new Error(`TODO 待实现:并行取数 + 读取侧过滤(${cookie})`);
}
