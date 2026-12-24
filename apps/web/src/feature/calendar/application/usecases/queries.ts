/**
 * 日历读路径的数据库查询(统一接口端点调用);
 * 入参校验统一在契约切面完成,查询信任切面产出的合法入参,
 * 产出形状对齐响应契约(calendarEntryViewSchema);
 * 周/月查询区间换算是纯日期数学,单一来源在域内(domain/week.ts、domain/month.ts)。
 */
import {
  and,
  eq,
  gt,
  gte,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  type SQL,
} from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { calendarEntry } from "@/db/schema";
import { formatUtcDate, MS_PER_DAY } from "@/util/date";
import {
  timestampToDateTime,
  type CalendarEntryView,
} from "@/feature/calendar/validation";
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

/** 作用:读本人单条日程(删除工具目标规范名称取数);不存在或非本人
 *  归一未找到(NOT_FOUND)。 */
export async function getCalendarEntry(
  userId: string,
  entryId: string,
): Promise<CalendarEntryView> {
  const rows = await listEntryViews(
    and(eq(calendarEntry.userId, userId), eq(calendarEntry.id, entryId)),
  );
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  return rows[0]!;
}

/** 作用:按账号读与日期闭区间有交集的条目(覆盖日期重叠查询);
 *  无时间条目按 entry_date 落入区间,带时间条目按 [开始, 结束) 与区间相交。 */
async function listEntriesInRange(
  userId: string,
  start: string,
  end: string,
): Promise<CalendarEntryView[]> {
  const rangeStart = `${start} 00:00:00`;
  const rangeEndExclusive = `${nextDate(end)} 00:00:00`;
  return listEntryViews(
    and(
      eq(calendarEntry.userId, userId),
      or(
        // 带时间条目:与查询日期区间重叠(半开区间)
        and(
          isNotNull(calendarEntry.startTime),
          or(
            and(
              isNotNull(calendarEntry.endTime),
              lt(calendarEntry.startTime, rangeEndExclusive),
              gt(calendarEntry.endTime, rangeStart),
            ),
            // 存量仅开始条目(endTime null):按开始时间落入区间
            and(
              isNull(calendarEntry.endTime),
              gte(calendarEntry.startTime, rangeStart),
              lt(calendarEntry.startTime, rangeEndExclusive),
            ),
          ),
        ),
        // 无时间条目:按所属日期落入闭区间
        and(
          isNull(calendarEntry.startTime),
          gte(calendarEntry.entryDate, start),
          lte(calendarEntry.entryDate, end),
        ),
      ),
    ),
  );
}

/** 闭区间末日 + 1 天("YYYY-MM-DD",UTC 字面日期运算)。 */
function nextDate(date: string): string {
  const startMs = Date.parse(`${date}T00:00:00Z`);
  return formatUtcDate(startMs + MS_PER_DAY);
}

/** 作用:按给定条件读条目视图主体,月度/周度区间查询与收纳候选读共用;
 *  时间列归一为 wire 完整日期时间,排序为日期升序、同日按开始时间先后。 */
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
      startTime:
        row.startTime === null ? null : timestampToDateTime(row.startTime),
      endTime: row.endTime === null ? null : timestampToDateTime(row.endTime),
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
