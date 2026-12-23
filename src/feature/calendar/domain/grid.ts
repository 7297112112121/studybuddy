/**
 * 周时间网格几何与条目展示派生（纯函数，无框架依赖）：
 * 槽位常量与时刻换算、槽位预填、条目按日分组、重叠色块布局与时间前缀。
 */
import { TIME_HHMM_RE } from "@/feature/calendar/validation";
import type { CalendarDisplayItem } from "@/feature/calendar/validation";

import type { DaySegment } from "./datetime";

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

/** 把当天段布局成周网格块，重叠条目在列内并列均分。 */
export function layoutDayBlocks(segments: DaySegment[]): WeekBlock[] {
  type Item = {
    entryId: string;
    start: number;
    end: number;
    segment: DaySegment;
  };
  const items: Item[] = segments
    .map((segment) => ({
      entryId: segment.entry.id,
      start: segment.startMinutes,
      end: segment.endMinutes,
      segment,
    }))
    .sort(
      (a, b) =>
        a.start - b.start ||
        a.entryId.localeCompare(b.entryId) ||
        a.segment.date.localeCompare(b.segment.date),
    );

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
        entryId: item.entryId,
        entry: item.segment.entry,
        date: item.segment.date,
        label: item.segment.label,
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
  entry: CalendarDisplayItem;
  date: string;
  label: string;
  leftPercent: number;
  widthPercent: number;
  startMinutes: number;
  durationMinutes: number;
};
