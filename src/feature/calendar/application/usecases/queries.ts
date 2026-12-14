/**
 * 日历读路径的数据库查询(统一接口端点调用);
 * 入参校验统一在契约切面完成,查询信任切面产出的合法入参,
 * 产出形状对齐响应契约(calendarEntryViewSchema);
 * 周/月查询区间换算是纯日期数学,单一来源在域内(domain/week.ts、domain/month.ts)。
 */
import { and, eq, gte, isNull, lte, type SQL } from "drizzle-orm";

import { db } from "@/config/db";
import { calendarEntry } from "@/db/schema";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import { monthRange } from "@/feature/calendar/domain/month";
import { weekRange } from "@/feature/calendar/domain/week";

/** 作用:按账号与月份区间读条目,排序为日期升序、同日按开始时间先后。 */
export async function listMonthEntries(
  userId: string,
  year: number,
  month: number,
): Promise<CalendarEntryView[]> {
  const { start, end } = monthRange(year, month);
  return listEntriesInRange(userId, start, end);
}

/** 作用:按账号与周区间读条目,排序与月度条目查询一致。 */
export async function listWeekEntries(
  userId: string,
  weekStart: string,
): Promise<CalendarEntryView[]> {
  const { start, end } = weekRange(weekStart);
  return listEntriesInRange(userId, start, end);
}

/** 作用:"HH:MM:SS" 截短为 "HH:MM"(time 列查询结果归一,秒位不泄漏到 UI)。 */
export function formatHhmm(time: string): string {
  return time.slice(0, 5);
}

/** 作用:读本人无计划日程集合(收纳候选,?scope=unplanned),
 *  排序与月度/周度条目查询同规。 */
export async function listUnplannedEntries(
  userId: string,
): Promise<CalendarEntryView[]> {
  return listEntryViews(
    and(eq(calendarEntry.userId, userId), isNull(calendarEntry.planId)),
  );
}

/** 作用:按账号读闭区间内的条目主体,供月度与周度查询共用,查询恒带 userId 条件。 */
async function listEntriesInRange(
  userId: string,
  start: string,
  end: string,
): Promise<CalendarEntryView[]> {
  return listEntryViews(
    and(
      eq(calendarEntry.userId, userId),
      gte(calendarEntry.entryDate, start),
      lte(calendarEntry.entryDate, end),
    ),
  );
}

/** 作用:按给定条件读条目视图主体,月度/周度区间查询与收纳候选读共用;
 *  时间列归一为 "HH:MM"(秒位不泄漏到 UI),排序为日期升序、同日按开始时间先后。 */
async function listEntryViews(
  where: SQL | undefined,
): Promise<CalendarEntryView[]> {
  const rows = await db
    .select({
      id: calendarEntry.id,
      date: calendarEntry.entryDate,
      title: calendarEntry.title,
      content: calendarEntry.content,
      startTime: calendarEntry.startTime,
      endTime: calendarEntry.endTime,
    })
    .from(calendarEntry)
    .where(where);

  return rows
    .map((row) => ({
      ...row,
      startTime: row.startTime === null ? null : formatHhmm(row.startTime),
      endTime: row.endTime === null ? null : formatHhmm(row.endTime),
    }))
    .sort(compareEntries);
}

/** 作用:同日排序比较——不带时间的条目在前,带时间按开始时间升序。 */
function compareEntries(a: CalendarEntryView, b: CalendarEntryView): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.startTime === null && b.startTime === null) return 0;
  if (a.startTime === null) return -1;
  if (b.startTime === null) return 1;
  return a.startTime < b.startTime ? -1 : a.startTime > b.startTime ? 1 : 0;
}
