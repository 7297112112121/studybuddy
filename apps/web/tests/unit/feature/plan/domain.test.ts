/**
 * plan 域线性视图纯函数单测(纯函数归属模块轨,零桩直测):
 * sortPlanEntries 实现 BR-6/BR-8(有时间按完整开始日期时间升序在前,无时间
 * 排后按定序值升序,同日期 null 序值最后),derivePlanRange 实现 BR-5/BR-11
 * (跨日条目区间终点计至结束日期,空计划 null)。模块未落地,预期全红。
 */
import { describe, expect, it } from "vitest";

import {
  derivePlanRange,
  formatPlanEntryTime,
  sortPlanEntries,
} from "@/feature/plan/domain/linear";
import type { PlanEntryView } from "@/feature/plan/validation";

/** 造条目基座:date 必填,title 固定,time 为完整日期时间可空,orderValue 可空。 */
function entry(
  id: string,
  date: string,
  time: { start: string; end: string | null } | null,
  orderValue: number | null = null,
): PlanEntryView {
  return {
    id,
    date,
    title: `条目-${id}`,
    content: null,
    startTime: time?.start ?? null,
    endTime: time?.end ?? null,
    orderValue,
  };
}

describe("sortPlanEntries:BR-6 有时间日程排序", () => {
  it("有时间日程按开始日期时间升序在前,早日期排在晚日期之前", () => {
    const sorted = sortPlanEntries([
      entry("b", "2026-12-16", {
        start: "2026-12-16T09:00",
        end: "2026-12-16T10:00",
      }),
      entry("a", "2026-12-14", {
        start: "2026-12-14T09:00",
        end: "2026-12-14T10:00",
      }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("同日期有时间日程按开始时间升序", () => {
    const sorted = sortPlanEntries([
      entry("late", "2026-12-14", {
        start: "2026-12-14T15:00",
        end: "2026-12-14T16:00",
      }),
      entry("early", "2026-12-14", {
        start: "2026-12-14T08:00",
        end: "2026-12-14T09:00",
      }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["early", "late"]);
  });

  it("定序值不影响有时间日程排序(手动定序不作用于其上)", () => {
    const sorted = sortPlanEntries([
      entry(
        "timed",
        "2026-12-14",
        { start: "2026-12-14T15:00", end: "2026-12-14T16:00" },
        1,
      ),
      entry(
        "timed2",
        "2026-12-15",
        { start: "2026-12-15T08:00", end: "2026-12-15T09:00" },
        9,
      ),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["timed", "timed2"]);
  });

  it("跨日条目与单日条目按开始日期时间升序", () => {
    const sorted = sortPlanEntries([
      entry("single", "2026-12-21", {
        start: "2026-12-21T08:00",
        end: "2026-12-21T09:00",
      }),
      entry("cross", "2026-12-20", {
        start: "2026-12-20T09:00",
        end: "2026-12-22T18:00",
      }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["cross", "single"]);
  });
});

describe("sortPlanEntries:BR-8 无时间日程排序", () => {
  it("无时间日程统一排在全部有时间日程之后", () => {
    const sorted = sortPlanEntries([
      entry("none", "2026-12-10", null, 1),
      entry("timed", "2026-12-20", {
        start: "2026-12-20T08:00",
        end: "2026-12-20T09:00",
      }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["timed", "none"]);
  });

  it("无时间日程同日期内按定序值升序", () => {
    const sorted = sortPlanEntries([
      entry("o2", "2026-12-14", null, 2),
      entry("o1", "2026-12-14", null, 1),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["o1", "o2"]);
  });

  it("无时间日程跨日期按日期升序,同日期再按定序值", () => {
    const sorted = sortPlanEntries([
      entry("d2", "2026-12-16", null, 1),
      entry("d1o2", "2026-12-14", null, 2),
      entry("d1o1", "2026-12-14", null, 1),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["d1o1", "d1o2", "d2"]);
  });

  it("无时间日程定序值缺序(null)排在有值之后(D-10 后仅存量残留形态)", () => {
    const sorted = sortPlanEntries([
      entry("null-o", "2026-12-14", null, null),
      entry("o1", "2026-12-14", null, 1),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["o1", "null-o"]);
  });

  it("同日期双缺序值(null,null) → 相互视为同级,保持原序", () => {
    const sorted = sortPlanEntries([
      entry("na", "2026-12-14", null, null),
      entry("nb", "2026-12-14", null, null),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["na", "nb"]);
  });

  it("同日期无时间日程序值相等 → 保持原序", () => {
    const sorted = sortPlanEntries([
      entry("o1a", "2026-12-14", null, 1),
      entry("o1b", "2026-12-14", null, 1),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["o1a", "o1b"]);
  });

  it("有时间日程同日期同开始时间 → 相互视为同级,保持原序", () => {
    const sorted = sortPlanEntries([
      entry("ta", "2026-12-14", {
        start: "2026-12-14T08:00",
        end: "2026-12-14T09:00",
      }),
      entry("tb", "2026-12-14", {
        start: "2026-12-14T08:00",
        end: "2026-12-14T09:00",
      }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["ta", "tb"]);
  });

  it.each([
    ["空集合", [] as PlanEntryView[], [] as string[]],
    ["单条", [entry("a", "2026-12-14", null)], ["a"]],
  ])("边界:%s → 原序返回", (_name, input, expected) => {
    expect(sortPlanEntries(input).map((e) => e.id)).toEqual(expected);
  });
});

describe("derivePlanRange:BR-5/BR-11 派生起止", () => {
  it("空集合 → null(空计划无区间)", () => {
    expect(derivePlanRange([])).toBeNull();
  });

  it("单成员 → 起止同为该成员日期", () => {
    expect(derivePlanRange([entry("a", "2026-12-14", null)])).toEqual({
      start: "2026-12-14",
      end: "2026-12-14",
    });
  });

  it("多成员 → 起止为最早与最晚成员日期(跨月)", () => {
    expect(
      derivePlanRange([
        entry("a", "2026-12-14", null),
        entry("b", "2027-01-03", {
          start: "2027-01-03T08:00",
          end: "2027-01-03T09:00",
        }),
        entry("c", "2026-12-20", null),
      ]),
    ).toEqual({ start: "2026-12-14", end: "2027-01-03" });
  });

  it("派生只看日期字面,与时间有无无关", () => {
    expect(
      derivePlanRange([
        entry("timed", "2026-12-15", {
          start: "2026-12-15T06:00",
          end: "2026-12-15T07:00",
        }),
        entry("none", "2026-12-14", null),
      ]),
    ).toEqual({ start: "2026-12-14", end: "2026-12-15" });
  });

  it("跨日条目 → 区间终点计至结束日期(BR-11)", () => {
    expect(
      derivePlanRange([
        entry("cross", "2026-12-20", {
          start: "2026-12-20T09:00",
          end: "2026-12-22T18:00",
        }),
        entry("mid", "2026-12-21", null),
      ]),
    ).toEqual({ start: "2026-12-20", end: "2026-12-22" });
  });

  it("跨年跨日条目 → 区间终点取次年结束日期", () => {
    expect(
      derivePlanRange([
        entry("cross-year", "2026-12-31", {
          start: "2026-12-31T22:00",
          end: "2027-01-02T02:00",
        }),
      ]),
    ).toEqual({ start: "2026-12-31", end: "2027-01-02" });
  });

  it("存量仅开始条目(endTime 为 null) → 区间终点取所属日期", () => {
    expect(
      derivePlanRange([
        entry("start-only", "2026-12-14", {
          start: "2026-12-14T09:00",
          end: null,
        }),
      ]),
    ).toEqual({ start: "2026-12-14", end: "2026-12-14" });
  });
});
describe("formatPlanEntryTime:BR-11 时间徽标文案", () => {
  it("无时间条目 → null", () => {
    expect(formatPlanEntryTime(entry("a", "2026-12-14", null))).toBeNull();
  });

  it("同日条目 → 时刻区间", () => {
    expect(
      formatPlanEntryTime(
        entry("a", "2026-12-14", {
          start: "2026-12-14T09:30",
          end: "2026-12-14T10:45",
        }),
      ),
    ).toBe("09:30–10:45");
  });

  it("跨日条目 → 含首尾日期与时刻", () => {
    expect(
      formatPlanEntryTime(
        entry("a", "2026-12-20", {
          start: "2026-12-20T09:00",
          end: "2026-12-22T18:00",
        }),
      ),
    ).toBe("12-20 09:00–12-22 18:00");
  });

  it("存量仅开始条目(endTime null) → 仅开始时刻", () => {
    expect(
      formatPlanEntryTime(
        entry("a", "2026-12-14", {
          start: "2026-12-14T09:30",
          end: null,
        }),
      ),
    ).toBe("09:30");
  });
});
