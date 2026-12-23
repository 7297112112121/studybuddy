/**
 * 日历读域选择器（纯函数，无框架依赖）：今日日程与未安排条目的过滤派生。
 */
import type { CalendarDisplayItem } from "@/feature/calendar/validation";

import { daySegments } from "./datetime";

/** 今日日程读域派生：当天被覆盖（半开区间）且带时间的条目（无时间条目
    归未安排卡，两卡按有无开始时间互斥，交集恒空）。 */
export function selectTodaysSchedule(
  entries: CalendarDisplayItem[],
  today: string,
): CalendarDisplayItem[] {
  return entries.filter(
    (entry) =>
      entry.startTime !== null &&
      daySegments(entry).some((segment) => segment.date === today),
  );
}

/** 未安排读域派生：无开始时间的条目，右栏未安排卡数据源。 */
export function selectWeekUnscheduled(
  entries: CalendarDisplayItem[],
): CalendarDisplayItem[] {
  return entries.filter((entry) => entry.startTime === null);
}
