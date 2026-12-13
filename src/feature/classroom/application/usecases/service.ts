/**
 * 文件作用:课堂代码域写路径用例(统一接口端点调用,Drizzle ORM 封装)。
 * 新建受名称唯一约束兜底(唯一冲突归一域码);保存为按份覆盖写入,
 * 后写胜出;指针写校验归属。
 */
import type {
  ClassroomCodeView,
  CreateClassroomCodeInput,
  SaveClassroomCodeInput,
} from "@/feature/classroom/validation";

/* ============================== 课堂代码写用例 ============================== */

/** 作用:新建课堂代码(空内容、默认语言 python);名称唯一冲突抛唯一冲突域码。 */
export async function createClassroomCode(
  _userId: string,
  _input: CreateClassroomCodeInput,
): Promise<ClassroomCodeView> {
  // 骨架占位:实现归 plan_and_implement
  throw new Error("尚未实现");
}

/** 作用:按份覆盖保存(内容+语言同次写入);无行或非本人份归一未找到(NOT_FOUND)。 */
export async function saveClassroomCode(
  _userId: string,
  _codeId: string,
  _input: SaveClassroomCodeInput,
): Promise<void> {
  // 骨架占位:实现归 plan_and_implement
  throw new Error("尚未实现");
}

/** 作用:写入上次打开指针;空指针即清除;指向份不存在或非本人归一未找到(NOT_FOUND)。 */
export async function updateLastOpenedCode(
  _userId: string,
  _codeId: string | null,
): Promise<void> {
  // 骨架占位:实现归 plan_and_implement
  throw new Error("尚未实现");
}
