/**
 * 文件作用:工作台读路径 usecase(统一接口端点调用,Drizzle 查询封装)。
 */
import type { WorkbenchLayoutView } from "@/feature/workbench/validation";

/** 作用:按账号读工作台摆放;无记录返回默认三卡列表。
 *  TODO(AXY-55):实现编排主体(plan_and_implement)。 */
export async function loadWorkbenchLayout(
  userId: string,
): Promise<WorkbenchLayoutView> {
  void userId;
  throw new Error("TODO(AXY-55): loadWorkbenchLayout 未实现");
}
