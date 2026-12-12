/**
 * 投送域 wire 契约锁(校验单一真源):定时规格形态互斥与界限、动作二选、
 * 内容文本界限、查询契约——契约即设计的正确性锁定,实现轨不得变更语义。
 */
import { describe, expect, it } from "vitest";

import {
  dispatchRuleCreatedViewSchema,
  dispatchRuleCreateSchema,
  dispatchRuleEnabledSchema,
  dispatchRuleUpdateSchema,
  dispatchRuleViewSchema,
  dispatchRuleViewsSchema,
  dispatchRulesQuerySchema,
} from "@/feature/dispatch/validation";

describe("dispatchScheduleSpec 定时规格互斥与界限(BR-4/BR-8)", () => {
  const base = {
    agentId: "agt-1",
    actionType: "greet" as const,
    contentText: "内容",
  };

  it("once 形态:缺 onceAt 拒绝,携带周期字段拒绝互斥", () => {
    const missing = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "once" },
    });
    expect(missing.success).toBe(false);

    const exclusive = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: {
        mode: "once",
        onceAt: "2026-12-12T08:00:00+08:00",
        time: "08:00",
      },
    });
    expect(exclusive.success).toBe(false);
  });

  it("daily 形态:time 必填且须 HH:mm", () => {
    const missing = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "daily" },
    });
    expect(missing.success).toBe(false);

    const bad = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "daily", time: "24:00" },
    });
    expect(bad.success).toBe(false);

    const ok = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "daily", time: "08:00" },
    });
    expect(ok.success).toBe(true);
  });

  it("weekly 形态:time+weekday 必配,weekday 界限 0-6", () => {
    const missing = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "weekly", time: "08:00" },
    });
    expect(missing.success).toBe(false);

    const outOfRange = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "weekly", time: "08:00", weekday: 7 },
    });
    expect(outOfRange.success).toBe(false);

    const ok = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "weekly", time: "08:00", weekday: 1 },
    });
    expect(ok.success).toBe(true);
  });

  it("monthly 形态:time+dayOfMonth 必配,dayOfMonth 界限 1-31", () => {
    const missing = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "monthly", time: "08:00" },
    });
    expect(missing.success).toBe(false);

    const ok = dispatchRuleCreateSchema.safeParse({
      ...base,
      scheduleSpec: { mode: "monthly", time: "08:00", dayOfMonth: 1 },
    });
    expect(ok.success).toBe(true);
  });

  it("内容文本必填且 2000 字上限;动作仅 greet/report", () => {
    const empty = dispatchRuleCreateSchema.safeParse({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "greet",
      contentText: "",
    });
    expect(empty.success).toBe(false);

    const badAction = dispatchRuleCreateSchema.safeParse({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "chat",
      contentText: "内容",
    });
    expect(badAction.success).toBe(false);
  });

  it("查询契约:agentId 必填", () => {
    expect(
      dispatchRulesQuerySchema.safeParse({ agentId: "agt-1" }).success,
    ).toBe(true);
    expect(dispatchRulesQuerySchema.safeParse({ agentId: "" }).success).toBe(
      false,
    );
  });

  it("四形态合法规格全数通过(once/daily/weekly 周日/monthly)", () => {
    const validSpecs = [
      { mode: "once", onceAt: "2026-12-12T08:00:00+08:00" },
      { mode: "daily", time: "00:00" },
      { mode: "daily", time: "23:59" },
      { mode: "weekly", time: "08:00", weekday: 0 },
      { mode: "weekly", time: "08:00", weekday: 6 },
      { mode: "monthly", time: "08:00", dayOfMonth: 1 },
      { mode: "monthly", time: "08:00", dayOfMonth: 31 },
    ] as const;
    for (const scheduleSpec of validSpecs) {
      const parsed = dispatchRuleCreateSchema.safeParse({
        ...base,
        scheduleSpec,
      });
      expect(parsed.success, JSON.stringify(scheduleSpec)).toBe(true);
    }
  });

  it("缺失必配字段逐一拒绝(每周的 time/weekday,每月的 time/dayOfMonth)", () => {
    const invalidSpecs = [
      { mode: "weekly", weekday: 1 },
      { mode: "monthly", dayOfMonth: 5 },
    ] as const;
    for (const scheduleSpec of invalidSpecs) {
      const parsed = dispatchRuleCreateSchema.safeParse({
        ...base,
        scheduleSpec,
      });
      expect(parsed.success, JSON.stringify(scheduleSpec)).toBe(false);
    }
  });

  it("跨形态互斥逐一拒绝(本形态外字段一概不得携带)", () => {
    const exclusiveSpecs = [
      { mode: "once", onceAt: "2026-12-12T08:00:00+08:00", weekday: 1 },
      { mode: "once", onceAt: "2026-12-12T08:00:00+08:00", dayOfMonth: 5 },
      { mode: "daily", time: "08:00", onceAt: "2026-12-12T08:00:00+08:00" },
      { mode: "daily", time: "08:00", weekday: 1 },
      { mode: "daily", time: "08:00", dayOfMonth: 5 },
      {
        mode: "weekly",
        time: "08:00",
        weekday: 1,
        onceAt: "2026-12-12T08:00:00+08:00",
      },
      { mode: "weekly", time: "08:00", weekday: 1, dayOfMonth: 5 },
      {
        mode: "monthly",
        time: "08:00",
        dayOfMonth: 5,
        onceAt: "2026-12-12T08:00:00+08:00",
      },
      { mode: "monthly", time: "08:00", dayOfMonth: 5, weekday: 1 },
    ] as const;
    for (const scheduleSpec of exclusiveSpecs) {
      const parsed = dispatchRuleCreateSchema.safeParse({
        ...base,
        scheduleSpec,
      });
      expect(parsed.success, JSON.stringify(scheduleSpec)).toBe(false);
    }
  });

  it("界限拒绝:weekday 越界/非整、dayOfMonth 越界/非整、time 格式", () => {
    const invalidSpecs = [
      { mode: "weekly", time: "08:00", weekday: -1 },
      { mode: "weekly", time: "08:00", weekday: 1.5 },
      { mode: "monthly", time: "08:00", dayOfMonth: 0 },
      { mode: "monthly", time: "08:00", dayOfMonth: 32 },
      { mode: "monthly", time: "08:00", dayOfMonth: 2.5 },
      { mode: "daily", time: "8:00" },
      { mode: "daily", time: "08:5" },
      { mode: "daily", time: "08:60" },
    ] as const;
    for (const scheduleSpec of invalidSpecs) {
      const parsed = dispatchRuleCreateSchema.safeParse({
        ...base,
        scheduleSpec,
      });
      expect(parsed.success, JSON.stringify(scheduleSpec)).toBe(false);
    }
  });

  it("enabled 缺省折停用,显式值透传", () => {
    const defaulted = dispatchRuleCreateSchema.safeParse({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "greet",
      contentText: "内容",
    });
    expect(defaulted.success).toBe(true);
    if (defaulted.success) {
      expect(defaulted.data.enabled).toBe(false);
    }

    const explicit = dispatchRuleCreateSchema.safeParse({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "greet",
      contentText: "内容",
      enabled: true,
    });
    expect(explicit.success).toBe(true);
    if (explicit.success) {
      expect(explicit.data.enabled).toBe(true);
    }
  });

  it("内容文本 2000 字恰过、2001 字拒;agentId 缺失拒", () => {
    const atLimit = dispatchRuleCreateSchema.safeParse({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "report",
      contentText: "字".repeat(2000),
    });
    expect(atLimit.success).toBe(true);

    const overLimit = dispatchRuleCreateSchema.safeParse({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "report",
      contentText: "字".repeat(2001),
    });
    expect(overLimit.success).toBe(false);

    const noAgent = dispatchRuleCreateSchema.safeParse({
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "report",
      contentText: "内容",
    });
    expect(noAgent.success).toBe(false);
  });
});

describe("其余 wire 契约消费面(BR-3/视图与回执)", () => {
  const VALID_VIEW = {
    id: "r-1",
    agentId: "agt-1",
    scheduleSpec: { mode: "daily", time: "08:00" },
    actionType: "report",
    contentText: "内容",
    enabled: false,
    createdAt: "2026-12-11T00:00:00.000Z",
    updatedAt: "2026-12-11T00:00:00.000Z",
  };

  it("更新契约:全可选,非法载荷拒绝", () => {
    expect(dispatchRuleUpdateSchema.safeParse({}).success).toBe(true);
    expect(
      dispatchRuleUpdateSchema.safeParse({ contentText: "改写" }).success,
    ).toBe(true);
    expect(
      dispatchRuleUpdateSchema.safeParse({
        actionType: "report",
      }).success,
    ).toBe(true);
    expect(
      dispatchRuleUpdateSchema.safeParse({
        scheduleSpec: { mode: "weekly", time: "09:00", weekday: 0 },
      }).success,
    ).toBe(true);
    expect(
      dispatchRuleUpdateSchema.safeParse({
        scheduleSpec: { mode: "daily" },
      }).success,
    ).toBe(false);
    expect(
      dispatchRuleUpdateSchema.safeParse({ contentText: "" }).success,
    ).toBe(false);
    expect(
      dispatchRuleUpdateSchema.safeParse({ actionType: "chat" }).success,
    ).toBe(false);
  });

  it("启停契约:布尔必填,缺失与非布尔拒绝", () => {
    expect(dispatchRuleEnabledSchema.safeParse({ enabled: true }).success).toBe(
      true,
    );
    expect(dispatchRuleEnabledSchema.safeParse({ enabled: false }).success).toBe(
      true,
    );
    expect(dispatchRuleEnabledSchema.safeParse({}).success).toBe(false);
    expect(
      dispatchRuleEnabledSchema.safeParse({ enabled: "yes" }).success,
    ).toBe(false);
  });

  it("视图契约:合法视图过,动作/形态/启停非法拒", () => {
    expect(dispatchRuleViewSchema.safeParse(VALID_VIEW).success).toBe(true);
    expect(
      dispatchRuleViewSchema.safeParse({
        ...VALID_VIEW,
        actionType: "chat",
      }).success,
    ).toBe(false);
    expect(
      dispatchRuleViewSchema.safeParse({
        ...VALID_VIEW,
        scheduleSpec: { mode: "daily" },
      }).success,
    ).toBe(false);
    expect(
      dispatchRuleViewSchema.safeParse({
        ...VALID_VIEW,
        enabled: "yes",
      }).success,
    ).toBe(false);
    expect(
      dispatchRuleViewsSchema.safeParse([VALID_VIEW]).success,
    ).toBe(true);
    expect(dispatchRuleViewsSchema.safeParse(VALID_VIEW).success).toBe(false);
  });

  it("创建回执契约:id 必填", () => {
    expect(dispatchRuleCreatedViewSchema.safeParse({ id: "r-1" }).success).toBe(
      true,
    );
    expect(dispatchRuleCreatedViewSchema.safeParse({}).success).toBe(false);
  });
});
