/**
 * 文件作用:工作台写路径 usecase(统一接口端点调用,Drizzle 写入封装)。
 */
import type { WorkbenchLayoutInput } from "@/feature/workbench/validation";

/** 作用:按账号 upsert 当前有序卡片类型列表(整表覆盖)。
 *  TODO(AXY-55):实现编排主体(plan_and_implement)。 */
export async function saveWorkbenchLayout(
  userId: string,
  input: WorkbenchLayoutInput,
): Promise<void> {
  void userId;
  void input;
  throw new Error("TODO(AXY-55): saveWorkbenchLayout 未实现");
}
