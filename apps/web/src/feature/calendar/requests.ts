/**
 * 日历域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供各域 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 */
import { requestContractResult } from "@/share/api/contract";
import {
  API_ROUTES,
  apiCalendarEntry,
  apiTimetableCourse,
} from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  calendarEntryViewsSchema,
  timetableOccurrenceViewsSchema,
  type CalendarEntryInput,
  type CalendarEntryView,
  type TimetableCourseInput,
  type TimetableCourseUpdateInput,
  type TimetableOccurrenceView,
  type TimetablePdfUploadInput,
} from "@/feature/calendar/validation";

/** 读端点:按周锚点(周一)取条目集合,以数据载荷(data)携带条目视图,
    载荷经响应契约 schema 复验。 */
export function fetchCalendarEntries(
  weekStart: string,
): Promise<ApiResult<CalendarEntryView[], ApiErrorCode>> {
  return requestContractResult<CalendarEntryView[]>(
    `${API_ROUTES.calendarEntries}?week=${encodeURIComponent(weekStart)}`,
    undefined,
    calendarEntryViewsSchema,
  );
}

/** 写端点:新增条目,成功载荷为新建条目视图(页面不消费,AI 工具读回)。 */
export function createCalendarEntry(
  input: CalendarEntryInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.calendarEntries, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** 写端点:更新指定条目。 */
export function updateCalendarEntry(
  entryId: string,
  input: CalendarEntryInput,
): Promise<ApiResult> {
  return requestContractResult(apiCalendarEntry(entryId), {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

/** 写端点:删除指定条目。 */
export function deleteCalendarEntry(entryId: string): Promise<ApiResult> {
  return requestContractResult(apiCalendarEntry(entryId), {
    method: "DELETE",
  });
}

/** 读端点(AXY-63):按周锚点取该周课程日程视图(条目视图同形 + courseId)。 */
export function fetchTimetableOccurrences(
  weekStart: string,
): Promise<ApiResult<TimetableOccurrenceView[], ApiErrorCode>> {
  return requestContractResult<TimetableOccurrenceView[]>(
    `${API_ROUTES.timetableCourses}?week=${encodeURIComponent(weekStart)}`,
    undefined,
    timetableOccurrenceViewsSchema,
  );
}

/** 写端点(AXY-63):手动创建一门课程。 */
export function createTimetableCourse(
  input: TimetableCourseInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.timetableCourses, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** 写端点(AXY-63):上传 PDF 课表(第 1 周周一 + data URL)直接生成。 */
export function uploadTimetablePdf(
  input: TimetablePdfUploadInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.timetableCoursesUpload, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** 写端点(AXY-63):整门更新课程事项/具体内容/时间范围。 */
export function updateTimetableCourse(
  courseId: string,
  input: TimetableCourseUpdateInput,
): Promise<ApiResult> {
  return requestContractResult(apiTimetableCourse(courseId), {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

/** 写端点(AXY-63):整门删除课程(全部周次日程一起消失)。 */
export function deleteTimetableCourse(courseId: string): Promise<ApiResult> {
  return requestContractResult(apiTimetableCourse(courseId), {
    method: "DELETE",
  });
}
