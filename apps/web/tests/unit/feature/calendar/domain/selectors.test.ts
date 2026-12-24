/**
 * 日历域读域派生 selector 单测:今日日程过滤(当天 + 被覆盖 + 有开始时间,
 * AXY-52 BR-07)、未安排过滤(无开始时间)与两卡互斥语义(交集恒空)。
 */
import { describe, expect, it } from "vitest";

import type { CalendarEntryView } from "@/feature/calendar/validation";
import {
  selectTodaysSchedule,
  selectWeekUnscheduled,
} from "@/feature/calendar/domain/selectors";

const TODAY = "2026-11-18";

function entry(overrides: Partial<CalendarEntryView>): CalendarEntryView {
  return {
    id: "e1",
    date: TODAY,
    title: "事项",
    content: null,
    startTime: null,
    endTime: null,
    ...overrides,
  };
}

describe("selectTodaysSchedule", () => {
  it("只收今天当天已安排时间的条目", () => {
    const entries = [
      entry({
        id: "a",
        startTime: "2026-11-18T09:00",
        endTime: "2026-11-18T10:00",
      }),
      entry({
        id: "b",
        date: "2026-11-19",
        startTime: "2026-11-19T10:00",
        endTime: "2026-11-19T11:00",
      }),
      entry({ id: "c", startTime: null }),
    ];
    expect(selectTodaysSchedule(entries, TODAY).map((e) => e.id)).toEqual([
      "a",
    ]);
  });

  it("跨日条目覆盖今天 → 收进今日安排卡(即使所属日期是昨天)", () => {
    const entries = [
      entry({
        id: "cross",
        date: "2026-11-17",
        startTime: "2026-11-17T09:00",
        endTime: "2026-11-19T18:00",
      }),
      entry({
        id: "ended-midnight",
        date: "2026-11-17",
        startTime: "2026-11-17T20:00",
        endTime: "2026-11-18T00:00",
      }),
    ];
    expect(selectTodaysSchedule(entries, TODAY).map((e) => e.id)).toEqual([
      "cross",
    ]);
  });
});

describe("selectWeekUnscheduled", () => {
  it("只收无开始时间的条目,跨日全收", () => {
    const entries = [
      entry({
        id: "a",
        startTime: "2026-11-18T09:00",
        endTime: "2026-11-18T10:00",
      }),
      entry({ id: "c", startTime: null }),
      entry({ id: "d", date: "2026-11-19", startTime: null }),
    ];
    expect(selectWeekUnscheduled(entries).map((e) => e.id)).toEqual(["c", "d"]);
  });
});

describe("两卡互斥", () => {
  it("今日已安排与未安排交集恒空", () => {
    const entries = [
      entry({
        id: "a",
        startTime: "2026-11-18T09:00",
        endTime: "2026-11-18T10:00",
      }),
      entry({ id: "c", startTime: null }),
    ];
    const scheduled = selectTodaysSchedule(entries, TODAY);
    const unscheduled = selectWeekUnscheduled(entries);
    const scheduledIds = new Set(scheduled.map((e) => e.id));
    expect(unscheduled.filter((e) => scheduledIds.has(e.id))).toEqual([]);
  });
});
