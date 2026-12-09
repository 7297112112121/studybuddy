/** 发布域读路径查询;产出供管理端清单合并、用户侧过滤与创建初始化消费。 */
import { db } from "@/common/db";
import { agentPublishState } from "@/db/schema";

export type AgentPublishStateRow = {
  agentId: string;
  published: boolean;
};

/** 读全部发布状态行;缺行即存量(视为已发布),判定在消费侧补齐。 */
export async function listAgentPublishStates(): Promise<
  AgentPublishStateRow[]
> {
  return db
    .select({
      agentId: agentPublishState.agentId,
      published: agentPublishState.published,
    })
    .from(agentPublishState);
}
