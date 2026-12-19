/**
 * 计划线性视图纯函数:成员集合排序定型与派生起止。
 * 排序规则:有时间日程按日期升序、同日按开始时间升序排在前;无时间日程
 * 统一排在全部有时间日程之后,同日期按定序值升序,缺序值排在有值之后。
 * 派生规则:起止取成员日程最早与最晚日期字面值,空集合无区间。
 */
import type { PlanEntryView, PlanRange } from "@/feature/plan/validation";

/** 作用:按上述排序规则定型计划成员集合,原集合不变。 */
export function sortPlanEntries(entries: PlanEntryView[]): PlanEntryView[] {
  return [...entries].sort((a, b) => {
    const aTimed = a.startTime !== null;
    const bTimed = b.startTime !== null;
    if (aTimed !== bTimed) return aTimed ? -1 : 1;
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (aTimed) {
      return (a.startTime ?? "") < (b.startTime ?? "")
        ? -1
        : (a.startTime ?? "") > (b.startTime ?? "")
          ? 1
          : 0;
    }
    // 无时间区段:同日期按定序值升序,缺序值排在有值之后
    if (a.orderValue === null && b.orderValue === null) return 0;
    if (a.orderValue === null) return 1;
    if (b.orderValue === null) return -1;
    return a.orderValue - b.orderValue;
  });
}

/** 作用:由成员集合派生计划起止区间,空集合返回 null。 */
export function derivePlanRange(entries: PlanEntryView[]): PlanRange {
  if (entries.length === 0) return null;
  let start = entries[0].date;
  let end = entries[0].date;
  for (const entry of entries) {
    if (entry.date < start) start = entry.date;
    if (entry.date > end) end = entry.date;
  }
  return { start, end };
}

/** 作用:计划卡片时间徽标文案;无时间条目返回 null,跨日条目含首尾日期。 */
export function formatPlanEntryTime(entry: PlanEntryView): string | null {
  // TODO(AXY-52): 跨日条目时间徽标文案实现待补
  throw new Error("Not implemented");
}
