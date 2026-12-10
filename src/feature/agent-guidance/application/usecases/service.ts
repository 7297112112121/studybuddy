/**
 * 平台级 agent 引导配置域读写服务:配置 upsert 写入幂等;开头提示词
 * 执行挂会话创建链路——新建会话时装配开头提示词并触发既有对话链路,
 * 由管家产出主动引导开场;操作经 pino 留痕。
 */
import { adminListAgents, triggerChat } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { agentGuidanceConfig } from "@/db/schema";
import { getAgentGuidance } from "@/feature/agent-guidance/application/usecases/queries";
import type { AdminAgentGuidanceInput } from "@/feature/agent-guidance/validation";

/** 设置指定平台级角色的引导配置;agent 存在性经管理端清单校验,未命中
 *  归一缺失(AI_AGENT_MISSING);开关关闭时开头提示词一并置空。 */
export async function setAgentGuidance(
  agentId: string,
  input: AdminAgentGuidanceInput,
  operatorId: string,
  cookie: string,
): Promise<void> {
  const agents = await adminListAgents(cookie);
  if (!agents.some((agent) => agent.id === agentId)) {
    throw new ApiError(AI_ERROR.AGENT_MISSING);
  }
  const openingPrompt = input.proactiveOnboarding
    ? (input.openingPrompt ?? null)
    : null;
  await db
    .insert(agentGuidanceConfig)
    .values({
      agentId,
      proactiveOnboarding: input.proactiveOnboarding,
      openingPrompt,
    })
    .onConflictDoUpdate({
      target: agentGuidanceConfig.agentId,
      set: {
        proactiveOnboarding: input.proactiveOnboarding,
        openingPrompt,
        updatedAt: new Date(),
      },
    });
  logger.info(
    { operatorId, agentId, proactiveOnboarding: input.proactiveOnboarding },
    "平台级角色引导配置变更",
  );
}

/** 新建会话时装配并执行开头提示词:未配置或开关未启用即静默跳过;
 *  启用时以开头提示词为首轮输入触发既有对话链路,管家回复即主动引导
 *  开场;执行失败留痕后返回,不阻断会话创建。 */
export async function runOpeningPrompt(
  agentId: string,
  sessionId: string,
  cookie: string,
): Promise<void> {
  const guidance = await getAgentGuidance(agentId);
  if (
    guidance === null ||
    !guidance.proactiveOnboarding ||
    guidance.openingPrompt === null
  ) {
    return;
  }
  try {
    await triggerChat(
      {
        agentId,
        sessionId,
        text: guidance.openingPrompt,
        senderName: "user",
      },
      cookie,
    );
  } catch (error) {
    logger.warn({ err: error, agentId, sessionId }, "开头提示词执行失败");
  }
}
