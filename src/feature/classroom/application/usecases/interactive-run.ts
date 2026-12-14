/**
 * 文件作用:交互运行用例——输入提交与覆盖式终止的写路径;会话生命周期归
 * 桥接适配器,已终止记录写入与滚动淘汰复用运行记录写路径;落库失败原样
 * 上抛,由契约切面归一,业务层不转译。
 */
import type {
  ClassroomRunInputMessage,
  ClassroomRunTerminateInput,
  ClassroomRunTerminateView,
} from "@/feature/classroom/validation";

/** 向名下交互会话提交输入:归属校验经桥接所有权语义,非名下会话拒绝。 */
export async function submitInteractiveRun(
  userId: string,
  input: ClassroomRunInputMessage,
): Promise<void> {
  // TODO 实现占位:桥接送达接线随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}

/** 终止名下交互会话:进程终止后已终止记录落库并滚动淘汰,回填记录标识。 */
export async function terminateInteractiveRun(
  userId: string,
  input: ClassroomRunTerminateInput,
): Promise<ClassroomRunTerminateView> {
  // TODO 实现占位:终止落库接线随实现波次落盘
  throw new Error("NOT_IMPLEMENTED");
}
