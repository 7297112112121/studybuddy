/**
 * 文件作用:计划域写/读路径 service(统一接口端点调用,Drizzle ORM 封装)。
 * 归属规则:日程与计划跨聚合只存引用,归属变更仅经收纳/移出两条通道;
 * 收纳拒绝换绑(已入他计划的日程不经过无计划态直接拒绝);删除计划只解除
 * 成员归属,日程条目零删除;无时间日程收纳时自动分配定序值为区段最大值加一。
 */
import type {
  PlanCreateInput,
  PlanEntriesView,
  PlanRenameInput,
  PlanView,
} from "@/feature/plan/validation";

/** 作用:新建计划并读回计划视图。 */
export async function createPlan(
  userId: string,
  input: PlanCreateInput,
): Promise<PlanView> {
  // TODO:insert 收 userId 与 name 映射,读回 id 与 name
  throw new Error(`NOT_IMPLEMENTED: createPlan(${userId})`);
}

/** 作用:重命名计划;未命中或非本人按未找到(NOT_FOUND)归一。 */
export async function renamePlan(
  userId: string,
  planId: string,
  input: PlanRenameInput,
): Promise<void> {
  // TODO:update 条件 id 与 user_id 同匹配,命中空序抛 ApiError(NOT_FOUND)
  throw new Error(`NOT_IMPLEMENTED: renamePlan(${userId}, ${planId})`);
}

/** 作用:删除计划;事务内删计划行并将成员日程归属与定序值置空,条目零删除;
 *  未命中或非本人按未找到(NOT_FOUND)归一且无写副作用。 */
export async function deletePlan(
  userId: string,
  planId: string,
): Promise<void> {
  // TODO:事务两步落定(删计划行 + 成员归属置空),零条目删除
  throw new Error(`NOT_IMPLEMENTED: deletePlan(${userId}, ${planId})`);
}

/** 作用:收纳本人无计划日程入计划;目标日程已属他计划抛输入无效
 *  (INVALID_INPUT)拒绝换绑;无时间日程自动分配定序值(区段最大值加一)。 */
export async function collectEntry(
  userId: string,
  planId: string,
  entryId: string,
): Promise<void> {
  // TODO:计划守卫(未命中/非本人归一 NOT_FOUND)→ 日程归属守卫(已属他计划
  // 抛 INVALID_INPUT)→ 无时间日程算定序值 → 落归属与序值
  throw new Error(
    `NOT_IMPLEMENTED: collectEntry(${userId}, ${planId}, ${entryId})`,
  );
}

/** 作用:将日程移出计划,仅置空归属与定序值,条目保留;成员条目不存在按
 *  未找到(NOT_FOUND)归一且无写副作用。 */
export async function removeEntry(
  userId: string,
  planId: string,
  entryId: string,
): Promise<void> {
  // TODO:update 置空 planId 与 orderValue,命中空序抛 ApiError(NOT_FOUND)
  throw new Error(
    `NOT_IMPLEMENTED: removeEntry(${userId}, ${planId}, ${entryId})`,
  );
}

/** 作用:读本人名下计划集合(仅属主,列表载荷不驮派生起止)。 */
export async function listPlans(userId: string): Promise<PlanView[]> {
  // TODO:select 仅 userId 条件,读回 id 与 name
  throw new Error(`NOT_IMPLEMENTED: listPlans(${userId})`);
}

/** 作用:读计划线性视图载荷:计划头(含派生起止)与排序定型后的成员集合。 */
export async function listPlanEntries(
  userId: string,
  planId: string,
): Promise<PlanEntriesView> {
  // TODO:计划头守卫(未命中/非本人归一 NOT_FOUND)→ 成员读出 → 域纯函数
  // 排序定型与派生区间组装载荷
  throw new Error(`NOT_IMPLEMENTED: listPlanEntries(${userId}, ${planId})`);
}
