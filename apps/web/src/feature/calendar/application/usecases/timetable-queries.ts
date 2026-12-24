/**
 * 课表课程读路径查询(AXY-63):按账号读课程规则并展开查询周课程日程;
 * 既有 queries.ts 不触碰,计划候选与 AI 日历工具不读本文件。
 */
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { timetableCourse } from "@/db/schema";
import {
  expandWeekOccurrences,
  type TimetableCourseRule,
} from "@/feature/calendar/domain/timetable";
import type {
  TimetableOccurrenceView,
  TimetableWeekParity,
} from "@/feature/calendar/validation";

/** 作用:读本人课程规则并展开指定周(周一锚点)课程日程,排序与既有周条目一致。 */
export async function listTimetableOccurrences(
  userId: string,
  weekStart: string,
): Promise<TimetableOccurrenceView[]> {
  const rows = await db
    .select({
      id: timetableCourse.id,
      title: timetableCourse.title,
      content: timetableCourse.content,
      weekday: timetableCourse.weekday,
      startTime: timetableCourse.startTime,
      endTime: timetableCourse.endTime,
      startWeek: timetableCourse.startWeek,
      endWeek: timetableCourse.endWeek,
      weekParity: timetableCourse.weekParity,
      firstWeekMonday: timetableCourse.firstWeekMonday,
    })
    .from(timetableCourse)
    .where(eq(timetableCourse.userId, userId));

  const courses: TimetableCourseRule[] = rows.map((row) => ({
    ...row,
    weekParity: row.weekParity as TimetableWeekParity,
  }));
  return expandWeekOccurrences(courses, weekStart);
}
