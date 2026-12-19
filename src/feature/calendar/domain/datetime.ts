/**
 * 日历条目覆盖日期派生(纯函数,无框架依赖):完整本地日期时间的半开区间
 * [开始, 结束) 覆盖日期切分与当天段文案。
 */
import type { CalendarEntryView } from "@/feature/calendar/validation";

/** 一个带时间条目在某个覆盖日的当天段(渲染与文案共用)。 */
export type DaySegment = {
  entry: CalendarEntryView;
  date: string;
  startMinutes: number;
  endMinutes: number;
  label: string;
};

/** 按半开区间 [开始, 结束) 切分覆盖日期为当天段;无时间条目返回空集。 */
export function daySegments(entry: CalendarEntryView): DaySegment[] {
  // TODO(AXY-52): 覆盖日期切分实现待补
  throw new Error("Not implemented");
}

/** 当天段文案:整日覆盖为「全天」,其余「HH:MM–HH:MM」(结束到日界显示 24:00)。 */
export function daySegmentLabel(
  startMinutes: number,
  endMinutes: number,
): string {
  // TODO(AXY-52): 当天段文案实现待补
  throw new Error("Not implemented");
}
