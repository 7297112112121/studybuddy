/**
 * 课表课程读路径查询(AXY-63):按账号读课程规则并展开查询周课程日程;
 * 既有 queries.ts 不触碰,计划候选与 AI 日历工具不读本文件。
 */
import type { TimetableOccurrenceView } from "@/feature/calendar/validation";

/** 作用:读本人课程规则并展开指定周(周一锚点)课程日程,排序与既有周条目一致。 */
export async function listTimetableOccurrences(
  _userId: string,
  _weekStart: string,
): Promise<TimetableOccurrenceView[]> {
  throw new Error("Not implemented: listTimetableOccurrences");
}
