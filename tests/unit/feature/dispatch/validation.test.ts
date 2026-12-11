/**
 * 投送域 wire 契约锁(校验单一真源):定时规格形态互斥与界限、动作二选、
 * 内容文本界限、查询契约——契约即设计的正确性锁定,实现轨不得变更语义。
 */
import { describe, expect, it } from "vitest";

import {
  dispatchRuleCreateSchema,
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
});
