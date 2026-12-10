/**
 * 用户角色域读路径查询;产出形状对齐响应契约(userRoleViewSchema),
 * 内部行形供写路径归属断言消费。
 */
import { and, desc, eq } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";

import { db } from "@/common/db";
import { modelConfig, positionModelBinding, userRole } from "@/db/schema";
import { rowToView as modelConfigRowToView } from "@/feature/model-config/application/usecases/queries";
import type { ModelConfigView } from "@/feature/model-config/validation";
import type { UserRoleView } from "@/feature/user-role/validation";

export type UserRoleRow = InferSelectModel<typeof userRole>;

/** 角色行 → 视图投影(日期折 ISO 字符串)。 */
function rowToView(row: UserRoleRow): UserRoleView {
  return {
    agentId: row.agentId,
    positionId: row.positionId,
    name: row.name,
    prompt: row.prompt,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 读归属用户的全部用户级角色(角色列表用户段取数),创建时间降序。 */
export async function listUserRoles(userId: string): Promise<UserRoleView[]> {
  const rows = await db
    .select()
    .from(userRole)
    .where(eq(userRole.userId, userId))
    .orderBy(desc(userRole.createdAt));
  return rows.map(rowToView);
}

/** 按框架 agent id 读角色行(写操作归属断言用)。 */
export async function findUserRole(
  agentId: string,
): Promise<UserRoleRow | undefined> {
  const [row] = await db
    .select()
    .from(userRole)
    .where(eq(userRole.agentId, agentId))
    .limit(1);
  return row;
}

/** 按归属用户与职位读角色行(同职位再创建转修改判定用)。 */
export async function findUserRoleByPosition(
  userId: string,
  positionId: string,
): Promise<UserRoleRow | undefined> {
  const [row] = await db
    .select()
    .from(userRole)
    .where(
      and(eq(userRole.userId, userId), eq(userRole.positionId, positionId)),
    )
    .limit(1);
  return row;
}

/** 读指定职位绑定的模型配置(用户级角色会话创建装配用);未绑定回 null。 */
export async function getPositionModelConfig(
  positionId: string,
): Promise<ModelConfigView | null> {
  const [row] = await db
    .select({ config: modelConfig })
    .from(positionModelBinding)
    .innerJoin(
      modelConfig,
      eq(positionModelBinding.modelConfigId, modelConfig.id),
    )
    .where(eq(positionModelBinding.positionId, positionId))
    .limit(1);
  return row ? modelConfigRowToView(row.config) : null;
}
