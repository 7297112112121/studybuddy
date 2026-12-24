/**
 * 课表课程域纯函数单测(AXY-63 场景 T-01/T-02/T-03):
 * 周次对齐、单双周/起止周过滤、指定周发生展开与展示项合并排序。
 */
import { describe, expect, it } from "vitest";

import {
  expandWeekOccurrences,
  mergeCalendarItems,
  occursInWeek,
  weekNumberFor,
  type TimetableCourseRule,
} from "@/feature/calendar/domain/timetable";
import type { CalendarDisplayItem } from "@/feature/calendar/validation";

const FIRST_MONDAY = "2026-09-07";

function course(
  overrides: Partial<TimetableCourseRule> & { id: string },
): TimetableCourseRule {
  return {
    title: "高等数学",
    content: "场地:A101 教师:张三",
    weekday: 3,
    startTime: "08:00",
    endTime: "09:40",
    startWeek: 1,
    endWeek: 16,
    weekParity: "all",
    firstWeekMonday: FIRST_MONDAY,
    ...overrides,
  };
}

describe("weekNumberFor:第 1 周周一对齐", () => {
  it("第 1 周周一至周日均为第 1 周,次周周一为第 2 周", () => {
    expect(weekNumberFor(FIRST_MONDAY, "2026-09-07")).toBe(1);
    expect(weekNumberFor(FIRST_MONDAY, "2026-09-13")).toBe(1);
    expect(weekNumberFor(FIRST_MONDAY, "2026-09-14")).toBe(2);
  });

  it("早于第 1 周周一的日期返回 ≤0;跨年按周顺延", () => {
    expect(weekNumberFor(FIRST_MONDAY, "2026-08-31")).toBe(0);
    expect(weekNumberFor(FIRST_MONDAY, "2026-12-28")).toBe(17);
  });
});

describe("occursInWeek:起止周 + 单双周过滤", () => {
  it("全周:含首尾周次,区间外不上课", () => {
    const rule = { startWeek: 1, endWeek: 16, weekParity: "all" as const };
    expect(occursInWeek(rule, 1)).toBe(true);
    expect(occursInWeek(rule, 16)).toBe(true);
    expect(occursInWeek(rule, 0)).toBe(false);
    expect(occursInWeek(rule, 17)).toBe(false);
  });

  it("单周仅奇数周、双周仅偶数周", () => {
    const odd = { startWeek: 1, endWeek: 16, weekParity: "odd" as const };
    const even = { startWeek: 1, endWeek: 16, weekParity: "even" as const };
    expect(occursInWeek(odd, 1)).toBe(true);
    expect(occursInWeek(odd, 3)).toBe(true);
    expect(occursInWeek(odd, 2)).toBe(false);
    expect(occursInWeek(even, 2)).toBe(true);
    expect(occursInWeek(even, 1)).toBe(false);
  });

  it("区间内再叠加单双周(6-9 周仅单周 → 7 周上课、6 周不上)", () => {
    const rule = { startWeek: 6, endWeek: 9, weekParity: "odd" as const };
    expect(occursInWeek(rule, 7)).toBe(true);
    expect(occursInWeek(rule, 6)).toBe(false);
  });
});

describe("expandWeekOccurrences:指定周展开", () => {
  it("命中周次 → 产出该周对应周几的课程日程视图(同形+courseId,id 派生)", () => {
    const occurrences = expandWeekOccurrences(
      [course({ id: "c1" })],
      "2026-09-07",
    );
    expect(occurrences).toEqual([
      {
        id: "c1:2026-09-09",
        courseId: "c1",
        date: "2026-09-09",
        title: "高等数学",
        content: "场地:A101 教师:张三",
        startTime: "2026-09-09T08:00",
        endTime: "2026-09-09T09:40",
      },
    ]);
  });

  it("周次区间外/早于第 1 周/单双周不匹配 → 空数组", () => {
    expect(expandWeekOccurrences([course({ id: "c1" })], "2026-12-28")).toEqual(
      [],
    );
    expect(expandWeekOccurrences([course({ id: "c1" })], "2026-08-31")).toEqual(
      [],
    );
    expect(
      expandWeekOccurrences(
        [course({ id: "c2", weekParity: "odd" })],
        "2026-09-14",
      ),
    ).toEqual([]);
  });

  it("多门课程同周 → 按日期与开始时间升序", () => {
    const occurrences = expandWeekOccurrences(
      [
        course({ id: "wed", weekday: 3, startTime: "08:00", endTime: "09:40" }),
        course({
          id: "mon-late",
          title: "英语",
          weekday: 1,
          startTime: "14:00",
          endTime: "15:40",
        }),
        course({
          id: "mon-early",
          title: "物理",
          weekday: 1,
          startTime: "09:00",
          endTime: "10:40",
        }),
      ],
      "2026-09-07",
    );
    expect(occurrences.map((item) => item.id)).toEqual([
      "mon-early:2026-09-07",
      "mon-late:2026-09-07",
      "wed:2026-09-09",
    ]);
  });
});

describe("mergeCalendarItems:普通条目与课程日程统一展示排序", () => {
  it("按日期升序、同日无时间在前、带时间按开始时间升序,保留 courseId 归属", () => {
    const entries: CalendarDisplayItem[] = [
      {
        id: "e-untimed",
        date: "2026-09-09",
        title: "交作业",
        content: null,
        startTime: null,
        endTime: null,
      },
      {
        id: "e-late",
        date: "2026-09-09",
        title: "组会",
        content: null,
        startTime: "2026-09-09T14:00",
        endTime: "2026-09-09T15:00",
      },
      {
        id: "e-next-day",
        date: "2026-09-10",
        title: "复习",
        content: null,
        startTime: "2026-09-10T08:00",
        endTime: "2026-09-10T09:00",
      },
    ];
    const occurrences = [
      {
        id: "c1:2026-09-09",
        courseId: "c1",
        date: "2026-09-09",
        title: "高等数学",
        content: null,
        startTime: "2026-09-09T08:00",
        endTime: "2026-09-09T09:40",
      },
    ];

    const merged = mergeCalendarItems(entries, occurrences);

    expect(merged.map((item) => item.id)).toEqual([
      "e-untimed",
      "c1:2026-09-09",
      "e-late",
      "e-next-day",
    ]);
    expect(merged[1].courseId).toBe("c1");
    expect(merged[0].courseId).toBeUndefined();
  });
});
