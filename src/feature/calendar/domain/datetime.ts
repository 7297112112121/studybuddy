/**
 * 日历条目覆盖日期派生(纯函数,无框架依赖):完整本地日期时间的半开区间
 * [开始, 结束) 覆盖日期切分与当天段文案。
 */
import { formatUtcDate, MS_PER_DAY } from "@/util/date";
import {
  dateOfDateTime,
  timeOfDateTime,
  type CalendarDisplayItem,
} from "@/feature/calendar/validation";

import { minutesToHhmm, SLOT_MINUTES, timeToMinutes } from "./grid";

/** 一个带时间条目在某个覆盖日的当天段(渲染与文案共用)。 */
export type DaySegment = {
  entry: CalendarDisplayItem;
  date: string;
  startMinutes: number;
  endMinutes: number;
  label: string;
};

/** 按半开区间 [开始, 结束) 切分覆盖日期为当天段;无时间条目返回空集。 */
export function daySegments(entry: CalendarDisplayItem): DaySegment[] {
  if (entry.startTime === null) return [];
  const startDate = dateOfDateTime(entry.startTime);
  const startMinutes = timeToMinutes(timeOfDateTime(entry.startTime));

  if (entry.endTime === null) {
    return [
      {
        entry,
        date: startDate,
        startMinutes,
        endMinutes: Math.min(startMinutes + SLOT_MINUTES, 24 * 60),
        label: timeOfDateTime(entry.startTime),
      },
    ];
  }

  const endDate = dateOfDateTime(entry.endTime);
  const endMinutes = timeOfMinutes(entry.endTime);
  const segments: DaySegment[] = [];
  let date = startDate;
  while (date <= endDate) {
    const segmentStart = date === startDate ? startMinutes : 0;
    const segmentEnd = date === endDate ? endMinutes : 24 * 60;
    if (segmentEnd > segmentStart) {
      segments.push({
        entry,
        date,
        startMinutes: segmentStart,
        endMinutes: segmentEnd,
        label: daySegmentLabel(segmentStart, segmentEnd),
      });
    }
    date = nextDate(date);
  }
  return segments;
}

/** 当天段文案:整日覆盖为「全天」,其余「HH:MM–HH:MM」(结束到日界显示 24:00)。 */
export function daySegmentLabel(
  startMinutes: number,
  endMinutes: number,
): string {
  if (startMinutes === 0 && endMinutes === 24 * 60) return "全天";
  const start = minutesToHhmm(startMinutes);
  const end = endMinutes === 24 * 60 ? "24:00" : minutesToHhmm(endMinutes);
  return `${start}–${end}`;
}

/** 完整日期时间 → 当日分钟数(内部取值收口)。 */
function timeOfMinutes(dateTime: string): number {
  return timeToMinutes(timeOfDateTime(dateTime));
}

/** 字面日期 + 1 天("YYYY-MM-DD",UTC 毫秒运算跨月跨年)。 */
function nextDate(date: string): string {
  return formatUtcDate(Date.parse(`${date}T00:00:00Z`) + MS_PER_DAY);
}
