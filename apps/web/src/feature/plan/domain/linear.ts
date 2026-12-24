/**
 * 计划线性视图纯函数:成员集合排序定型与派生起止。
 * 排序规则:有时间日程按日期升序、同日按开始时间升序排在前;无时间日程
 * 统一排在全部有时间日程之后,同日期按定序值升序,缺序值排在有值之后。
 * 派生规则:起止取成员日程最早与最晚日期字面值,空集合无区间。
 */
import { dateOfDateTime, timeOfDateTime } from "@/feature/calendar/validation";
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

/** 作用:由成员集合派生计划起止区间,空集合返回 null;跨日条目计至结束日期。 */
export function derivePlanRange(entries: PlanEntryView[]): PlanRange {
  if (entries.length === 0) return null;
  let start = startDateOf(entries[0]);
  let end = endDateOf(entries[0]);
  for (const entry of entries) {
    const entryStart = startDateOf(entry);
    const entryEnd = endDateOf(entry);
    if (entryStart < start) start = entryStart;
    if (entryEnd > end) end = entryEnd;
  }
  return { start, end };
}

/** 成员条目起始日期:带时间取开始日期,无时间取所属日期。 */
function startDateOf(entry: PlanEntryView): string {
  return entry.startTime === null
    ? entry.date
    : dateOfDateTime(entry.startTime);
}

/** 成员条目结束日期:带结束时间取结束日期,仅开始/无时间取所属日期。 */
function endDateOf(entry: PlanEntryView): string {
  if (entry.startTime !== null && entry.endTime !== null) {
    return dateOfDateTime(entry.endTime);
  }
  return startDateOf(entry);
}

/** 作用:计划卡片时间徽标文案;无时间条目返回 null,跨日条目含首尾日期。 */
export function formatPlanEntryTime(entry: PlanEntryView): string | null {
  if (entry.startTime === null) return null;
  const startDate = dateOfDateTime(entry.startTime);
  const startClock = timeOfDateTime(entry.startTime);
  if (entry.endTime === null) return startClock;
  const endDate = dateOfDateTime(entry.endTime);
  const endClock = timeOfDateTime(entry.endTime);
  if (startDate === endDate) return `${startClock}–${endClock}`;
  return `${startDate.slice(5)} ${startClock}–${endDate.slice(5)} ${endClock}`;
}
