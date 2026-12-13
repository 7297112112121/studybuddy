/**
 * 文件作用:课堂代码域读路径用例(统一接口端点调用,Drizzle ORM 封装)。
 * 列表视图携带上次打开指针;按份读以会话用户作用域,越界归一未找到(NOT_FOUND)。
 */
import type {
  ClassroomCodeListView,
  ClassroomCodeView,
} from "@/feature/classroom/validation";

/* ============================== 课堂代码读用例 ============================== */

/** 作用:读名下全部课堂代码(创建序)与上次打开指针;DB 异常向上抛,由端点归一流归一。 */
export async function listClassroomCodes(
  _userId: string,
): Promise<ClassroomCodeListView> {
  // 骨架占位:实现归 plan_and_implement
  throw new Error("尚未实现");
}

/** 作用:按会话用户与代码 id 读单份视图;无行或非本人份归一未找到(NOT_FOUND)。 */
export async function getClassroomCode(
  _userId: string,
  _codeId: string,
): Promise<ClassroomCodeView> {
  // 骨架占位:实现归 plan_and_implement
  throw new Error("尚未实现");
}
