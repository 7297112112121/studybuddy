/**
 * 课表课程写路径 service(AXY-63):手动创建、整门更新、整门删除、PDF 上传
 * 导入(校验→提取→规则解析→全部校验→单事务批量写入);既有 service.ts
 * 不触碰。条目不存在或非本人抛 ApiError(NOT_FOUND);导入失败抛契约化
 * 字段级错误且不产生写入。
 */
import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { timetableCourse } from "@/db/schema";
import {
  extractPdfPageTexts,
  parseTimetablePdf,
  type TimetableCourseDraft,
} from "@/feature/calendar/domain/timetable-pdf";
import {
  timetableCourseInputSchema,
  type TimetableCourseInput,
  type TimetableCourseUpdateInput,
  type TimetablePdfUploadInput,
} from "@/feature/calendar/validation";

const PDF_FIELD_ERROR = {
  dataUrl: "calendar.error.pdfUnrecognized",
} as const;

/** 作用:手动创建一门课程规则(归属 userId),整门规则落一行。 */
export async function createTimetableCourse(
  userId: string,
  input: TimetableCourseInput,
): Promise<void> {
  await db.insert(timetableCourse).values({
    userId,
    title: input.title,
    content: input.content,
    weekday: input.weekday,
    startTime: input.startTime,
    endTime: input.endTime,
    startWeek: input.startWeek,
    endWeek: input.endWeek,
    weekParity: input.weekParity,
    firstWeekMonday: input.firstWeekMonday,
  });
}

/** 作用:整门更新课程的事项/具体内容/时间范围,条件为 id 与 userId 同时
 *  匹配;未命中抛 NOT_FOUND。 */
export async function updateTimetableCourse(
  userId: string,
  courseId: string,
  input: TimetableCourseUpdateInput,
): Promise<void> {
  const rows = await db
    .update(timetableCourse)
    .set({
      title: input.title,
      content: input.content,
      startTime: input.startTime,
      endTime: input.endTime,
      updatedAt: new Date(),
    })
    .where(
      and(eq(timetableCourse.id, courseId), eq(timetableCourse.userId, userId)),
    )
    .returning({ id: timetableCourse.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 作用:整门删除课程规则,条件为 id 与 userId 同时匹配;未命中抛
 *  NOT_FOUND。 */
export async function deleteTimetableCourse(
  userId: string,
  courseId: string,
): Promise<void> {
  const rows = await db
    .delete(timetableCourse)
    .where(
      and(eq(timetableCourse.id, courseId), eq(timetableCourse.userId, userId)),
    )
    .returning({ id: timetableCourse.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 作用:PDF 上传导入:解码 data URL → 提取页文本 → 规则解析 → 全部课程
 *  校验(含第 1 周周一)→ 单事务批量写入;任一环节失败整份不写入,识别失败
 *  抛字段级契约错误。 */
export async function importTimetableCoursesFromPdf(
  userId: string,
  input: TimetablePdfUploadInput,
): Promise<void> {
  const bytes = decodePdfDataUrl(input.dataUrl);
  let pages;
  try {
    pages = await extractPdfPageTexts(bytes);
  } catch {
    throw new ApiError(API_ERROR.INVALID_INPUT, { ...PDF_FIELD_ERROR });
  }
  const parsed = parseTimetablePdf(pages);
  if (!parsed.ok || parsed.courses.length === 0) {
    throw new ApiError(API_ERROR.INVALID_INPUT, { ...PDF_FIELD_ERROR });
  }
  const validated = validateDrafts(parsed.courses, input.firstWeekMonday);
  await db.transaction(async (tx) => {
    await tx.insert(timetableCourse).values(
      validated.map((course) => ({
        userId,
        ...course,
        firstWeekMonday: input.firstWeekMonday,
      })),
    );
  });
}

/** data URL("data:application/pdf;base64,...") → 字节。 */
function decodePdfDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice("data:application/pdf;base64,".length);
  return Buffer.from(base64, "base64");
}

/** 全部课程草稿经同一入参 schema 校验(含第 1 周周一);任一不合法整份拒收。 */
function validateDrafts(
  drafts: TimetableCourseDraft[],
  firstWeekMonday: string,
): TimetableCourseDraft[] {
  const validated: TimetableCourseDraft[] = [];
  for (const draft of drafts) {
    const parsed = timetableCourseInputSchema.safeParse({
      ...draft,
      firstWeekMonday,
    });
    if (!parsed.success) {
      throw new ApiError(API_ERROR.INVALID_INPUT, { ...PDF_FIELD_ERROR });
    }
    const { firstWeekMonday: _firstWeekMonday, ...rest } = parsed.data;
    validated.push(rest);
  }
  return validated;
}
