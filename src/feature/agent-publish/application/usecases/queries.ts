/** 发布域读路径查询;产出供管理端清单合并、用户侧过滤与创建初始化消费。 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import {
  GRADING_BINDING_ROW_ID,
  agentPublishState,
  gradingBinding,
} from "@/db/schema";

export type AgentPublishStateRow = {
  agentId: string;
  published: boolean;
  memoryEnabled?: boolean;
};

/** 读指定 agent 的记忆开关（AXY-57）：缺行按关闭；预定义实例由调用侧兜底。 */
export async function readAgentMemoryEnabled(
  agentId: string,
): Promise<boolean> {
  const rows = await db
    .select({ memoryEnabled: agentPublishState.memoryEnabled })
    .from(agentPublishState)
    .where(eq(agentPublishState.agentId, agentId))
    .limit(1);
  return rows[0]?.memoryEnabled ?? false;
}

/** 读全部发布状态行;缺行一律按未发布处理(AXY-31 语义反转,默认不可见),
 *  判定在消费侧补齐。 */
export async function listAgentPublishStates(): Promise<
  AgentPublishStateRow[]
> {
  return db
    .select({
      agentId: agentPublishState.agentId,
      published: agentPublishState.published,
      memoryEnabled: agentPublishState.memoryEnabled,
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
  const rows = await db
    .select({
      agentId: gradingBinding.agentId,
      operatedBy: gradingBinding.operatedBy,
      updatedAt: gradingBinding.updatedAt,
    })
    .from(gradingBinding)
    .where(eq(gradingBinding.id, GRADING_BINDING_ROW_ID))
    .limit(1);
  return rows[0] ?? null;
}
