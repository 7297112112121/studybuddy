/**
 * 日历读域选择器（纯函数，无框架依赖）：今日日程与未安排条目的过滤派生。
 */
import type { CalendarEntryView } from "@/feature/calendar/validation";

/** 今日日程读域派生：今天当天已安排时间的条目（无时间条目归未安排卡，
    两卡按有无开始时间互斥，交集恒空）。 */
export function selectTodaysSchedule(
  entries: CalendarEntryView[],
  today: string,
): CalendarEntryView[] {
  // TODO(AXY-52): 改为当天被覆盖判定(半开区间)待实现
  return entries.filter(
    (entry) => entry.date === today && entry.startTime !== null,
  );
}

/** 未安排读域派生：无开始时间的条目，右栏未安排卡数据源。 */
export function selectWeekUnscheduled(
  entries: CalendarEntryView[],
): CalendarEntryView[] {
  return entries.filter((entry) => entry.startTime === null);
}
