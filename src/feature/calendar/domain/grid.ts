/**
 * 周时间网格几何与条目展示派生（纯函数，无框架依赖）：
 * 槽位常量与时刻换算、槽位预填、条目按日分组、重叠色块布局与时间前缀。
 */
import { TIME_HHMM_RE } from "@/feature/calendar/validation";
import type { CalendarEntryView } from "@/feature/calendar/validation";

/** "HH:MM" 换算为当日分钟数 0–1439（非法输入抛 RangeError，仅内部可信输入）。 */
export function timeToMinutes(time: string): number {
  if (!TIME_HHMM_RE.test(time)) {
    throw new RangeError(`invalid HH:MM time: ${time}`);
  }
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  return hour * 60 + minute;
}

/** 分钟数换算为 "HH:MM"（零填充，刻度与实时线标签共用）。 */
export function minutesToHhmm(minutes: number): string {
  const hour = String(Math.floor(minutes / 60)).padStart(2, "0");
  const minute = String(minutes % 60).padStart(2, "0");
  return `${hour}:${minute}`;
}

/** 周时间网格几何：30 分钟槽（单日 48 槽）与每分钟列高像素，槽预填、
    色块兜底时长、时刻轴定位与滚动锚定共用同一来源。 */
export const SLOT_MINUTES = 30;
export const SLOTS_PER_DAY = (24 * 60) / SLOT_MINUTES;
export const PX_PER_MINUTE = 2;

/** 点击位置分钟数换算为所在 30 分钟槽的起点（"HH:00" 或 "HH:30"，向下取整）。 */
export function slotPrefillStart(minutes: number): string {
  return minutesToHhmm(Math.floor(minutes / SLOT_MINUTES) * SLOT_MINUTES);
}

/** 周视图槽位新建默认时长（分钟）——预填终点 = 起点 + 此值（业务规则：默认 1 小时）。 */
export const CREATE_DEFAULT_DURATION_MINUTES = 60;

/** 槽起点 + 默认时长的预填终点；跨过 24:00 的槽（23:00/23:30）返回空串，回退「有起点无终点」形态。 */
export function slotPrefillEnd(minutes: number): string {
  const endMinutes =
    Math.floor(minutes / SLOT_MINUTES) * SLOT_MINUTES +
    CREATE_DEFAULT_DURATION_MINUTES;
  return endMinutes < 24 * 60 ? minutesToHhmm(endMinutes) : "";
}

/** 条目时间前缀：双时间「HH:MM–HH:MM」、仅开始「HH:MM」、无时间 null。 */
export function timePrefix(entry: CalendarEntryView): string | null {
  if (entry.startTime === null) return null;
  return entry.endTime === null
    ? entry.startTime
    : `${entry.startTime}–${entry.endTime}`;
}

/** 条目按日期分组（周视图时间网格与月视图网格摘要共用）。 */
export function groupEntriesByDate(
  entries: CalendarEntryView[],
): Map<string, CalendarEntryView[]> {
  const byDate = new Map<string, CalendarEntryView[]>();
  for (const entry of entries) {
    const list = byDate.get(entry.date);
    if (list) {
      list.push(entry);
    } else {
      byDate.set(entry.date, [entry]);
    }
  }
  return byDate;
}

/** 把单日带时间条目布局成周网格块，重叠条目在列内并列均分。 */
export function layoutDayBlocks(dayEntries: CalendarEntryView[]): WeekBlock[] {
  type Item = {
    id: string;
    start: number;
    end: number;
    entry: CalendarEntryView;
  };
  const items: Item[] = dayEntries
    .filter((entry) => entry.startTime !== null)
    .map((entry) => ({
      id: entry.id,
      start: timeToMinutes(entry.startTime as string),
      end:
        entry.endTime === null
          ? timeToMinutes(entry.startTime as string) + SLOT_MINUTES // 无结束时间按单槽时长计
          : timeToMinutes(entry.endTime),
      entry,
    }))
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));

  const blocks: WeekBlock[] = [];
  let cluster: Item[] = [];
  let clusterEnd = -1;
  let lanes: number[] = [];

  const flush = (): void => {
    if (cluster.length === 0) return;
    const width = 100 / cluster.length;
    for (const item of cluster) {
      const lane = lanes.findIndex((laneEnd) => laneEnd <= item.start);
      const laneIndex = lane === -1 ? lanes.length : lane;
      if (lane === -1) lanes.push(item.end);
      else lanes[laneIndex] = item.end;
      blocks.push({
        entryId: item.id,
        entry: item.entry,
        leftPercent: laneIndex * width,
        widthPercent: width,
        startMinutes: item.start,
        durationMinutes: item.end - item.start,
      });
    }
    cluster = [];
    lanes = [];
  };

  for (const item of items) {
    if (cluster.length > 0 && item.start >= clusterEnd) {
      flush();
    }
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flush();

  return blocks;
}

export type WeekBlock = {
  entryId: string;
  /** 块对应原条目引用（与 entryId 同源产出），渲染直取，勿再按 id 回查。 */
  entry: CalendarEntryView;
  leftPercent: number;
  widthPercent: number;
  startMinutes: number;
  durationMinutes: number;
};
