/**
 * 用户角色域读路径查询(方法壳,业务实现待落地);产出形状对齐响应契约
 * (userRoleViewSchema)。
 */
import type { InferSelectModel } from "drizzle-orm";

import type { userRole } from "@/db/schema";
import type { ModelConfigView } from "@/validation/admin";
import type { UserRoleView } from "@/validation/user-role";

export type UserRoleRow = InferSelectModel<typeof userRole>;

/** 读归属用户的全部用户级角色(角色列表用户段取数)。 */
export async function listUserRoles(userId: string): Promise<UserRoleView[]> {
  // TODO: 查 user_role 按 userId,投影为视图(日期折 ISO 字符串)
  throw new Error("TODO: 待实现");
}

/** 按框架 agent id 读角色行(写操作归属断言用)。 */
export async function findUserRole(
  agentId: string,
): Promise<UserRoleRow | undefined> {
  // TODO: 查 user_role 主键
  throw new Error("TODO: 待实现");
}

/** 按归属用户与职位读角色行(同职位再创建转修改判定用)。 */
export async function findUserRoleByPosition(
  userId: string,
  positionId: string,
): Promise<UserRoleRow | undefined> {
  // TODO: 查 user_role 按 (userId, positionId)
  throw new Error("TODO: 待实现");
}

/** 读指定职位绑定的模型配置(用户级角色会话创建装配用);未绑定回 null。 */
export async function getPositionModelConfig(
  positionId: string,
): Promise<ModelConfigView | null> {
  // TODO: position_model_binding 内联 model_config,投影对齐 ModelConfigView
  throw new Error("TODO: 待实现");
}
