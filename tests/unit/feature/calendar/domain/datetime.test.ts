/**
 * calendar 覆盖日期派生纯函数单测(AXY-52 BR-06/BR-07):
 * daySegments 按半开区间 [开始, 结束) 切分覆盖日期当天段,daySegmentLabel
 * 产出当天段文案(整日「全天」、结束到日界显示 24:00)。模块未落地,预期全红。
 */
import { describe, expect, it } from "vitest";

import type { CalendarEntryView } from "@/feature/calendar/validation";
import {
  daySegmentLabel,
  daySegments,
} from "@/feature/calendar/domain/datetime";

function entry(
  startTime: string | null,
  endTime: string | null,
  date = "2026-12-20",
): CalendarEntryView {
  return {
    id: "e1",
    date,
    title: "条目",
    content: null,
    startTime,
    endTime,
  };
}

describe("daySegments:覆盖日期切分(半开区间)", () => {
  it("无时间条目 → 空集", () => {
    expect(daySegments(entry(null, null))).toEqual([]);
  });

  it("单日条目 → 单个当天段(09:00–18:00)", () => {
    const source = entry("2026-12-20T09:00", "2026-12-20T18:00");
    expect(daySegments(source)).toEqual([
      {
        entry: source,
        date: "2026-12-20",
        startMinutes: 540,
        endMinutes: 1080,
        label: "09:00–18:00",
      },
    ]);
  });

  it("跨日条目 → 开始日/中间日/结束日三段(中间日「全天」)", () => {
    const source = entry("2026-12-20T09:00", "2026-12-22T18:00");
    expect(daySegments(source)).toEqual([
      {
        entry: source,
        date: "2026-12-20",
        startMinutes: 540,
        endMinutes: 1440,
        label: "09:00–24:00",
      },
      {
        entry: source,
        date: "2026-12-21",
        startMinutes: 0,
        endMinutes: 1440,
        label: "全天",
      },
      {
        entry: source,
        date: "2026-12-22",
        startMinutes: 0,
        endMinutes: 1080,
        label: "00:00–18:00",
      },
    ]);
  });

  it("零点边界:结束恰为次日 00:00 → 次日不计入覆盖", () => {
    const source = entry("2026-12-20T20:00", "2026-12-21T00:00");
    expect(daySegments(source)).toEqual([
      {
        entry: source,
        date: "2026-12-20",
        startMinutes: 1200,
        endMinutes: 1440,
        label: "20:00–24:00",
      },
    ]);
  });

  it("跨年:2026-12-31 22:00 → 2027-01-01 02:00 两段", () => {
    const source = entry("2026-12-31T22:00", "2027-01-01T02:00");
    expect(daySegments(source)).toEqual([
      {
        entry: source,
        date: "2026-12-31",
        startMinutes: 1320,
        endMinutes: 1440,
        label: "22:00–24:00",
      },
      {
        entry: source,
        date: "2027-01-01",
        startMinutes: 0,
        endMinutes: 120,
        label: "00:00–02:00",
      },
    ]);
  });

  it("存量仅开始条目(endTime null) → 单日 30 分钟短段,标注仅开始时刻", () => {
    const source = entry("2026-12-20T09:00", null);
    expect(daySegments(source)).toEqual([
      {
        entry: source,
        date: "2026-12-20",
        startMinutes: 540,
        endMinutes: 570,
        label: "09:00",
      },
    ]);
  });
});

describe("daySegmentLabel:当天段文案", () => {
  it.each([
    [0, 1440, "全天"],
    [540, 1440, "09:00–24:00"],
    [0, 1080, "00:00–18:00"],
    [540, 1080, "09:00–18:00"],
  ])("(%i, %i) → %s", (start, end, expected) => {
    expect(daySegmentLabel(start, end)).toBe(expected);
  });
});
