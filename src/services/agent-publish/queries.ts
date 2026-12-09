/** 发布域读路径查询;产出供管理端清单合并、用户侧过滤与创建初始化消费。 */

export type AgentPublishStateRow = {
  agentId: string;
  published: boolean;
};

/** 读全部发布状态行;缺行即存量(视为已发布),判定在消费侧补齐。 */
export async function listAgentPublishStates(): Promise<
  AgentPublishStateRow[]
> {
  // TODO 待实现:发布状态表全量查询
  throw new Error("TODO: 待实现");
}
