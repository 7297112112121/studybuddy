/**
 * 课表课程写路径 service(AXY-63):手动创建、整门更新、整门删除、PDF 上传
 * 导入(校验→提取→规则解析→全部校验→单事务批量写入);既有 service.ts
 * 不触碰。条目不存在或非本人抛 ApiError(NOT_FOUND);导入失败抛契约化
 * 字段级错误且不产生写入。
 */
import type {
  TimetableCourseInput,
  TimetableCourseUpdateInput,
  TimetablePdfUploadInput,
} from "@/feature/calendar/validation";

/** 作用:手动创建一门课程规则(归属 userId),整门规则落一行。 */
export async function createTimetableCourse(
  _userId: string,
  _input: TimetableCourseInput,
): Promise<void> {
  throw new Error("Not implemented: createTimetableCourse");
}

/** 作用:整门更新课程的事项/具体内容/时间范围,条件为 id 与 userId 同时
 *  匹配;未命中抛 NOT_FOUND。 */
export async function updateTimetableCourse(
  _userId: string,
  _courseId: string,
  _input: TimetableCourseUpdateInput,
): Promise<void> {
  throw new Error("Not implemented: updateTimetableCourse");
}

/** 作用:整门删除课程规则,条件为 id 与 userId 同时匹配;未命中抛
 *  NOT_FOUND。 */
export async function deleteTimetableCourse(
  _userId: string,
  _courseId: string,
): Promise<void> {
  throw new Error("Not implemented: deleteTimetableCourse");
}

/** 作用:PDF 上传导入:解码 data URL → 提取页文本 → 规则解析 → 全部课程
 *  校验(含第 1 周周一)→ 单事务批量写入;任一环节失败整份不写入,识别失败
 *  抛字段级契约错误。 */
export async function importTimetableCoursesFromPdf(
  _userId: string,
  _input: TimetablePdfUploadInput,
): Promise<void> {
  throw new Error("Not implemented: importTimetableCoursesFromPdf");
}
