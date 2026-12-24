/**
 * admin 域 agent 创建/删除编排(AXY-31)——
 * 创建:框架创建(adminCreateAgent)→ 显式初始化未发布状态行(BR-2)→
 * 　modelConfigId 缺省跳过,否则 upsertAgentModelBinding;框架成功而
 * 　后续失败补偿删框架 agent,不产生半生效(E-2 先例,补偿失败留痕)。
 * 删除:框架删除(adminDeleteAgent,级联全部会话,BR-6)→ 发布状态行
 * 　与模型绑定行清理;清理失败留痕不上抛(E-2 处置:残留行无害,列表
 * 　以框架为准);重复删除归一缺失码(S-8,由转发层 404 折算)。
 */
import { adminCreateAgent, adminDeleteAgent } from "@/share/ai/agent-client";
import type { AdminAgentCreateInput } from "@/feature/admin/validation";
import {
  deleteAgentPublishState,
  initAgentPublishState,
} from "@/feature/agent-publish/application/usecases/service";
import { deleteDispatchRulesForAgent } from "@/feature/dispatch/application/usecases/service";
import {
  deleteAgentModelBinding,
  upsertAgentModelBinding,
} from "@/feature/model-config/application/usecases/service";
import { deletePresetRegistryByAgent } from "@/feature/preset-agent/application/usecases/service";
import { logger } from "@/config/logger";

/** 创建 agent:回框架资源 id;默认未发布(BR-2,前端后续经发布通道放行)。 */
export async function createAdminAgent(
  input: AdminAgentCreateInput,
  cookie: string,
): Promise<{ id: string }> {
  // 模型绑定归 Next 侧绑定表,不入框架创建载荷
  const { modelConfigId, ...frameworkInput } = input;
  const created = await adminCreateAgent(frameworkInput, cookie);
  try {
    await initAgentPublishState(created.id);
    if (modelConfigId !== undefined) {
      await upsertAgentModelBinding(created.id, modelConfigId);
    }
  } catch (error) {
    // 补偿删框架 agent,避免悬空半生效;补偿失败留痕后原样上抛,
    // 不以补偿结果掩盖落库故障(与用户域创建补偿同语义)
    try {
      await adminDeleteAgent(created.id, cookie);
    } catch (compensationError) {
      logger.warn(
        { err: compensationError, agentId: created.id },
        "补偿删框架 agent 失败",
      );
    }
    throw error;
  }
  logger.info({ agentId: created.id }, "管理员创建 agent");
  return created;
}

/** 删除 agent:框架级联删除 + Next 侧行清理,204 空回执语义。 */
export async function deleteAdminAgent(
  agentId: string,
  cookie: string,
): Promise<void> {
  // 框架删除先行:404(不存在/重复删除)经转发层折算缺失码上抛,
  // 不进入行清理(无资源则无残留)
  await adminDeleteAgent(agentId, cookie);
  try {
    await deleteAgentPublishState(agentId);
    await deleteAgentModelBinding(agentId);
    // AXY-32 投送规则级联(BR-9):清理失败留痕不上抛——残留规则无调度
    // 注册与生效前提(agent 已删),由对账机制注销
    await deleteDispatchRulesForAgent(agentId);
    // AXY-50 来源登记清理臂(BR-05):释放预定义防重占位,允许重加;
    // 清理失败留痕不上抛(残留登记行无害,agent 已删)
    await deletePresetRegistryByAgent(agentId);
  } catch (error) {
    // E-2:Next 侧行清理失败留痕不上抛——agent 已删,残留行无害
    // (用户侧列表以框架清单为准),人工清理入口不在本期
    logger.warn({ err: error, agentId }, "agent 删除链 Next 侧行清理失败");
  }
}
