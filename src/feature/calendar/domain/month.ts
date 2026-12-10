/**
 * 月度日期数学与月网格构建（纯函数，无框架依赖）：
 * 月网格构建、月份加减、年月解析与月度查询区间换算。
 */
import { daysInMonth, formatUtcDate, MS_PER_DAY } from "@/util/date";

import { parseYearMonth } from "@/feature/calendar/validation";

/** 构建 6 行 × 7 列月网格，周一为每周首日，含邻月补位格（inMonth 为 false）。 */
export function buildMonthGrid(
  year: number,
  month: number,
  today: string,
): MonthCell[] {
  // 该月 1 日的星期（周日为 0），换算为周一首日的偏移天数
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingBlanks = (firstWeekday + 6) % 7;
  const firstCellMs = Date.UTC(year, month - 1, 1) - leadingBlanks * MS_PER_DAY;

  const cells: MonthCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellMs = firstCellMs + i * MS_PER_DAY;
    const cellDate = new Date(cellMs);
    cells.push({
      date: formatUtcDate(cellMs),
      inMonth: cellDate.getUTCMonth() + 1 === month,
      isToday: formatUtcDate(cellMs) === today,
    });
  }
  return cells;
}

export type MonthCell = { date: string; inMonth: boolean; isToday: boolean };

/** 月份加减，delta 可正可负，自动进退位。 */
export function addMonths(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  return { year: Math.floor(total / 12), month: (total % 12) + 1 };
}

/** 日期所在年月解析："YYYY-MM-DD" 经年月 wire 收口折算；输入恒为上游
    已验合法日期，非法输入抛 RangeError（与 weekStartFor 同语义）。 */
export function monthOf(date: string): { year: number; month: number } {
  const parsed = parseYearMonth(date.slice(0, 7));
  if (parsed === null) {
    throw new RangeError(`invalid date: ${date}`);
  }
  return parsed;
}

/** "YYYY-MM-DD" → "M月D日"（去前导零），今日日程标题等短日期文案用。 */
export function formatMonthDay(date: string): string {
  const [, month, day] = date.split("-");
  return `${Number(month)}月${Number(day)}日`;
}

/** 作用:给出该月的日期闭区间("YYYY-MM-DD"),作为月度条目查询的入参来源。 */
export function monthRange(
  year: number,
  month: number,
): { start: string; end: string } {
  return {
    start: `${year}-${String(month).padStart(2, "0")}-01`,
    end: `${year}-${String(month).padStart(2, "0")}-${String(daysInMonth(year, month)).padStart(2, "0")}`,
  };
}
