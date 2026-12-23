/**
 * 课表课程周次换算(纯函数,无框架依赖,无 React/DB):周次对齐、指定周
 * 课程日程展开与普通条目/课程日程展示项合并排序。
 * 课程规则单一真源;课程日程只读时派生,不物化存储。
 */
import type {
  CalendarDisplayItem,
  TimetableCourseInput,
  TimetableOccurrenceView,
  TimetableWeekParity,
} from "@/feature/calendar/validation";

import { weekRange } from "./week";

/** 课程规则(展开输入):课程行 id + 规则字段。 */
export type TimetableCourseRule = Pick<
  TimetableCourseInput,
  | "title"
  | "content"
  | "weekday"
  | "startTime"
  | "endTime"
  | "startWeek"
  | "endWeek"
  | "weekParity"
  | "firstWeekMonday"
> & { id: string };

/** 作用:计算 date 相对 firstWeekMonday 的周次(1 起;date 早于第 1 周周一为 ≤0)。 */
export function weekNumberFor(_firstWeekMonday: string, _date: string): number {
  throw new Error("Not implemented: weekNumberFor");
}

/** 作用:单门课程是否在给定周次上课(起止周含端点 + 单/双周过滤)。 */
export function occursInWeek(
  _course: Pick<TimetableCourseRule, "startWeek" | "endWeek" | "weekParity">,
  _weekNumber: number,
): boolean {
  throw new Error("Not implemented: occursInWeek");
}

/** 作用:展开指定查询周(周一锚点)内的课程日程视图,按日期/开始时间排序;
 *  发生 id 为 `${courseId}:${date}`,startTime/endTime 为当日完整本地日期时间。 */
export function expandWeekOccurrences(
  _courses: TimetableCourseRule[],
  _weekStart: string,
): TimetableOccurrenceView[] {
  void weekRange;
  void (undefined as TimetableWeekParity | undefined);
  throw new Error("Not implemented: expandWeekOccurrences");
}

/** 作用:合并普通条目与课程日程为统一展示列表,按日期升序、同日带时间
 *  按开始时间升序(无时间在前)。 */
export function mergeCalendarItems(
  _entries: CalendarDisplayItem[],
  _occurrences: TimetableOccurrenceView[],
): CalendarDisplayItem[] {
  throw new Error("Not implemented: mergeCalendarItems");
}
