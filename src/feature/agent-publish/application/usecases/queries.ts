/** 发布域读路径查询;产出供管理端清单合并、用户侧过滤与创建初始化消费。 */
import { db } from "@/config/db";
import { agentPublishState } from "@/db/schema";

export type AgentPublishStateRow = {
  agentId: string;
  published: boolean;
};

/** 读全部发布状态行;缺行一律按未发布处理(AXY-31 语义反转,默认不可见),
 *  判定在消费侧补齐。 */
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

/** 批改绑定行窄投影(AXY-51):平台级单行,无行即未绑定。 */
export type GradingBindingRow = {
  agentId: string;
  operatedBy: string;
  updatedAt: Date;
};

/** 作用:读批改绑定单行(固定主键),无行回 null(未绑定态)。 */
export async function readGradingBindingRow(): Promise<GradingBindingRow | null> {
  // TODO(AXY-51): 实现归 plan_and_implement——按 GRADING_BINDING_ROW_ID 读单行
  throw new Error("NOT_IMPLEMENTED");
}
