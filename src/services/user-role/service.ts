/**
 * 用户角色域写路径服务(方法壳,业务实现待落地):创建(同职位已有即转
 * 修改)、修改、删除;删除时框架 agent 级联删其全部会话,角色行与对话
 * 记录一并移除;操作经 pino 留痕(操作者、角色、归属用户)。
 */
import type {
  UserRoleUpsertInput,
  UserRoleUpdateInput,
  UserRoleView,
} from "@/validation/user-role";

/**
 * 创建用户级角色:职位存在性校验,同职位已有角色转修改路径;框架侧以
 * 用户会话创建属主 agent(名称=角色名,系统提示词=提示词),框架成功后
 * 落 Next 侧行;框架成功而落库失败时补偿删框架 agent,保证不产生半生效。
 */
export async function upsertUserRole(
  userId: string,
  input: UserRoleUpsertInput,
  cookie: string,
): Promise<UserRoleView> {
  // TODO: 职位存在性校验 → findUserRoleByPosition 分臂 → userCreateAgent →
  // 插行(失败补偿删框架 agent)→ 留痕
  throw new Error("TODO: 待实现");
}

/**
 * 修改用户级角色:归属断言(角色不存在或不属于本人归一未找到);框架侧
 * 修改属主 agent 名称与系统提示词后更新本行,保证下一轮对话按新设定。
 */
export async function updateUserRole(
  userId: string,
  agentId: string,
  input: UserRoleUpdateInput,
  cookie: string,
): Promise<UserRoleView> {
  // TODO: findUserRole 归属断言 → userUpdateAgent → 更新行 → 留痕
  throw new Error("TODO: 待实现");
}

/**
 * 删除用户级角色:归属断言(归一未找到);框架侧删除属主 agent(级联删
 * 全部会话,对话记录一并移除)后删本行,删除幂等(重复删除无二次效果)。
 */
export async function deleteUserRole(
  userId: string,
  agentId: string,
  cookie: string,
): Promise<void> {
  // TODO: findUserRole 归属断言 → userDeleteAgent → 删行 → 留痕
  throw new Error("TODO: 待实现");
}
