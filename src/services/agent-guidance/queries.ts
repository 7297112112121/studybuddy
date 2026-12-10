/**
 * 平台级 agent 引导配置域读路径查询(方法壳,业务实现待落地)。
 */

/** 引导配置视图:开头提示词仅开关启用时有值。 */
export type AgentGuidanceView = {
  proactiveOnboarding: boolean;
  openingPrompt: string | null;
};

/** 读指定 agent 的引导配置;缺行回 null(未配置,默认被动应答)。 */
export async function getAgentGuidance(
  agentId: string,
): Promise<AgentGuidanceView | null> {
  // TODO: 查 agent_guidance_config 主键,缺行回 null
  throw new Error("TODO: 待实现");
}
