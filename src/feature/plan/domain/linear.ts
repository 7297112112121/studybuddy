/**
 * 计划线性视图纯函数:成员集合排序定型与派生起止。
 * 排序规则:有时间日程按日期升序、同日按开始时间升序排在前;无时间日程
 * 统一排在全部有时间日程之后,同日期按定序值升序,缺序值排在有值之后。
 * 派生规则:起止取成员日程最早与最晚日期字面值,空集合无区间。
 */
import type { PlanEntryView, PlanRange } from "@/feature/plan/validation";

/** 作用:按上述排序规则定型计划成员集合,原集合不变。 */
export function sortPlanEntries(entries: PlanEntryView[]): PlanEntryView[] {
  // TODO:排序实现落定(有时间在前、无时间排后按定序值升序、缺序值最后)
  throw new Error("NOT_IMPLEMENTED: sortPlanEntries");
}

/** 作用:由成员集合派生计划起止区间,空集合返回 null。 */
export function derivePlanRange(entries: PlanEntryView[]): PlanRange {
  // TODO:最早/最晚日期派生实现落定
  throw new Error("NOT_IMPLEMENTED: derivePlanRange");
}
