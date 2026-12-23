/**
 * 课表课程周次换算(纯函数,无框架依赖,无 React/DB):周次对齐、指定周
 * 课程日程展开与普通条目/课程日程展示项合并排序。
 * 课程规则单一真源;课程日程只读时派生,不物化存储。
 */
import { formatUtcDate, MS_PER_DAY } from "@/util/date";
import type {
  CalendarDisplayItem,
  TimetableCourseInput,
  TimetableOccurrenceView,
} from "@/feature/calendar/validation";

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
export function weekNumberFor(firstWeekMonday: string, date: string): number {
  const firstMs = Date.parse(`${firstWeekMonday}T00:00:00Z`);
  const dateMs = Date.parse(`${date}T00:00:00Z`);
  return Math.floor((dateMs - firstMs) / (7 * MS_PER_DAY)) + 1;
}

/** 作用:单门课程是否在给定周次上课(起止周含端点 + 单/双周过滤)。 */
export function occursInWeek(
  course: Pick<TimetableCourseRule, "startWeek" | "endWeek" | "weekParity">,
  weekNumber: number,
): boolean {
  if (weekNumber < course.startWeek || weekNumber > course.endWeek) {
    return false;
  }
  if (course.weekParity === "odd") return weekNumber % 2 === 1;
  if (course.weekParity === "even") return weekNumber % 2 === 0;
  return true;
}

/** 作用:展开指定查询周(周一锚点)内的课程日程视图,按日期/开始时间排序;
 *  发生 id 为 `${courseId}:${date}`,startTime/endTime 为当日完整本地日期时间。 */
export function expandWeekOccurrences(
  courses: TimetableCourseRule[],
  weekStart: string,
): TimetableOccurrenceView[] {
  const weekStartMs = Date.parse(`${weekStart}T00:00:00Z`);
  const occurrences: TimetableOccurrenceView[] = [];
  for (const course of courses) {
    const date = formatUtcDate(weekStartMs + (course.weekday - 1) * MS_PER_DAY);
    const weekNumber = weekNumberFor(course.firstWeekMonday, date);
    if (!occursInWeek(course, weekNumber)) continue;
    occurrences.push({
      id: `${course.id}:${date}`,
      courseId: course.id,
      date,
      title: course.title,
      content: course.content,
      startTime: `${date}T${course.startTime}`,
      endTime: `${date}T${course.endTime}`,
    });
  }
  return occurrences.sort(compareDisplayItems);
}

/** 作用:合并普通条目与课程日程为统一展示列表,按日期升序、同日带时间
 *  按开始时间升序(无时间在前)。 */
export function mergeCalendarItems(
  entries: CalendarDisplayItem[],
  occurrences: TimetableOccurrenceView[],
): CalendarDisplayItem[] {
  return [...entries, ...occurrences].sort(compareDisplayItems);
}

/** 展示项排序:日期升序;同日无时间在前,带时间按开始时间升序,同值按 id 稳定排序。 */
function compareDisplayItems(
  a: CalendarDisplayItem,
  b: CalendarDisplayItem,
): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.startTime === null && b.startTime !== null) return -1;
  if (a.startTime !== null && b.startTime === null) return 1;
  if (
    a.startTime !== null &&
    b.startTime !== null &&
    a.startTime !== b.startTime
  ) {
    return a.startTime < b.startTime ? -1 : 1;
  }
  return a.id.localeCompare(b.id);
}
