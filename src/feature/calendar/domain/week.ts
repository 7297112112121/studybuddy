/**
 * 周锚点日期数学与周序列构建（纯函数，无框架依赖）：
 * 周一锚点换算、周内七天序列、周加减与周度查询区间换算。
 */
import { formatUtcDate, MS_PER_DAY } from "@/util/date";

import { isValidDateString } from "@/feature/calendar/validation";

/** 周内星期键（周一首），周表头列序与 buildWeekDays 产出共用。 */
export type WeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

const WEEKDAY_KEYS: WeekdayKey[] = [
  "mon",
  "tue",
  "wed",
  "thu",
  "fri",
  "sat",
  "sun",
];

/** 周视图单日展示模型（buildWeekDays 产出，UI 层只读消费）。 */
export type WeekDay = {
  date: string;
  weekdayKey: WeekdayKey;
  isToday: boolean;
};

/** 给出日期所在周的周一；date 不是合法 "YYYY-MM-DD" 时抛 RangeError。 */
export function weekStartFor(date: string): string {
  if (!isValidDateString(date)) {
    throw new RangeError(`invalid date: ${date}`);
  }
  const [year, month, day] = date.split("-").map(Number);
  // 该日星期（周日为 0），换算为周一首日的偏移天数（周一为 0）
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offset = (weekday + 6) % 7;
  return formatUtcDate(Date.UTC(year, month - 1, day) - offset * MS_PER_DAY);
}

/** 由周一锚点给出周内 7 天，列序周一首，并逐日标记是否今天。 */
export function buildWeekDays(weekStart: string, today: string): WeekDay[] {
  const startMs = Date.parse(`${weekStart}T00:00:00Z`);
  return WEEKDAY_KEYS.map((weekdayKey, i) => {
    const date = formatUtcDate(startMs + i * MS_PER_DAY);
    return { date, weekdayKey, isToday: date === today };
  });
}

/** 周一锚点加减 delta 周，跨月跨年由 UTC 毫秒运算兜住。 */
export function addWeeks(weekStart: string, delta: number): string {
  const startMs = Date.parse(`${weekStart}T00:00:00Z`);
  return formatUtcDate(startMs + delta * 7 * MS_PER_DAY);
}

/** "YYYY-MM-DD" → 周内星期键（周一首），右栏未安排卡行首展示用。 */
export function weekdayKeyOf(date: string): WeekdayKey {
  const weekday = new Date(Date.parse(`${date}T00:00:00Z`)).getUTCDay();
  return WEEKDAY_KEYS[(weekday + 6) % 7];
}

/** 作用:由周一锚点给出该周闭区间(周一至周日),作为周度条目查询的入参来源。 */
export function weekRange(weekStart: string): { start: string; end: string } {
  const startMs = Date.parse(`${weekStart}T00:00:00Z`);
  return {
    start: weekStart,
    end: formatUtcDate(startMs + 6 * MS_PER_DAY),
  };
}
