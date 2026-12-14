/**
 * plan 域线性视图纯函数单测(纯函数归属模块轨,零桩直测):
 * sortPlanEntries 实现 BR-6/BR-8(有时间按日期+开始时间升序在前,无时间
 * 排后按定序值升序,同日期 null 序值最后),derivePlanRange 实现 BR-5
 * (成员最早/最晚日期派生,空计划 null)。模块未落地,预期全红。
 */
import { describe, expect, it } from "vitest";

import { derivePlanRange, sortPlanEntries } from "@/feature/plan/domain/linear";
import type { PlanEntryView } from "@/feature/plan/validation";

/** 造条目基座:date 必填,title 固定,time 可空,orderValue 可空。 */
function entry(
  id: string,
  date: string,
  time: { start: string; end: string } | null,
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
  it("有时间日程按日期升序在前,早日期排在晚日期之前", () => {
    const sorted = sortPlanEntries([
      entry("b", "2026-12-16", { start: "09:00", end: "10:00" }),
      entry("a", "2026-12-14", { start: "09:00", end: "10:00" }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it("同日期有时间日程按开始时间升序", () => {
    const sorted = sortPlanEntries([
      entry("late", "2026-12-14", { start: "15:00", end: "16:00" }),
      entry("early", "2026-12-14", { start: "08:00", end: "09:00" }),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["early", "late"]);
  });

  it("定序值不影响有时间日程排序(手动定序不作用于其上)", () => {
    const sorted = sortPlanEntries([
      entry("timed", "2026-12-14", { start: "15:00", end: "16:00" }, 1),
      entry("timed2", "2026-12-15", { start: "08:00", end: "09:00" }, 9),
    ]);
    expect(sorted.map((e) => e.id)).toEqual(["timed", "timed2"]);
  });
});

describe("sortPlanEntries:BR-8 无时间日程排序", () => {
  it("无时间日程统一排在全部有时间日程之后", () => {
    const sorted = sortPlanEntries([
      entry("none", "2026-12-10", null, 1),
      entry("timed", "2026-12-20", { start: "08:00", end: "09:00" }),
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
      entry("ta", "2026-12-14", { start: "08:00", end: "09:00" }),
      entry("tb", "2026-12-14", { start: "08:00", end: "09:00" }),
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

describe("derivePlanRange:BR-5 派生起止", () => {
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
        entry("b", "2027-01-03", { start: "08:00", end: "09:00" }),
        entry("c", "2026-12-20", null),
      ]),
    ).toEqual({ start: "2026-12-14", end: "2027-01-03" });
  });

  it("派生只看日期字面,与时间有无无关", () => {
    expect(
      derivePlanRange([
        entry("timed", "2026-12-15", { start: "06:00", end: "07:00" }),
        entry("none", "2026-12-14", null),
      ]),
    ).toEqual({ start: "2026-12-14", end: "2026-12-15" });
  });
});
