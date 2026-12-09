/**
 * 职位域写路径服务:新增/修改/删除(硬删,删除即移出清单,不追溯已创建
 * 的用户级角色);名称唯一预检,重复归一输入无效(INVALID_INPUT);操作
 * 经 pino 留痕(操作者、对象)。
 */
import type {
  AdminPositionCreateInput,
  AdminPositionUpdateInput,
  PositionView,
} from "@/validation/admin";

/** 新增职位:名称唯一预检,重复归一输入无效(INVALID_INPUT)。 */
export async function createPosition(
  input: AdminPositionCreateInput,
  operatorId: string,
): Promise<PositionView> {
  throw new Error(
    `TODO 待实现:唯一预检(${input.name})→ 落库 → 留痕(${operatorId})`,
  );
}

/** 修改职位:行未命中归一未找到(NOT_FOUND);名称变更时唯一预检排除自身。 */
export async function updatePosition(
  id: string,
  input: AdminPositionUpdateInput,
  operatorId: string,
): Promise<PositionView> {
  throw new Error(
    `TODO 待实现:命中检查(${id})→ 名称变更预检 → 缺省合并更新 → 留痕(${operatorId})`,
  );
}

/** 删除职位(硬删);行未命中归一未找到(NOT_FOUND)。 */
export async function deletePosition(
  id: string,
  operatorId: string,
): Promise<void> {
  throw new Error(`TODO 待实现:命中检查(${id})→ 删除 → 留痕(${operatorId})`);
}
