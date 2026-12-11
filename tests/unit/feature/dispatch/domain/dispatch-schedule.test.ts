/**
 * 闹钟式规格 → cron 折算域内纯函数锁:once 单分钟单次、daily/weekly/
 * monthly 展开;非法组合防御臂返回 null。契约即设计的正确性锁定。
 */
import { describe, expect, it } from "vitest";

import { scheduleSpecToCron } from "@/feature/dispatch/domain/dispatch-schedule";

describe("scheduleSpecToCron cron 折算", () => {
  it("once:一次性时刻折算为单分钟 cron(单次触发)", () => {
    expect(
      scheduleSpecToCron({
        mode: "once",
        onceAt: "2026-12-25T08:05:00+08:00",
      }),
    ).toBe("5 8 25 12 *");
  });

  it("daily:每天 HH:mm", () => {
    expect(scheduleSpecToCron({ mode: "daily", time: "08:05" })).toBe(
      "5 8 * * *",
    );
  });

  it("weekly:每周几 HH:mm", () => {
    expect(
      scheduleSpecToCron({ mode: "weekly", time: "08:05", weekday: 1 }),
    ).toBe("5 8 * * 1");
  });

  it("monthly:每月几号 HH:mm", () => {
    expect(
      scheduleSpecToCron({ mode: "monthly", time: "08:05", dayOfMonth: 31 }),
    ).toBe("5 8 31 * *");
  });

  it("非法组合防御臂:缺字段或非法时刻返回 null", () => {
    expect(scheduleSpecToCron({ mode: "once" })).toBeNull();
    expect(scheduleSpecToCron({ mode: "daily", time: "99:99" })).toBeNull();
    expect(scheduleSpecToCron({ mode: "weekly", time: "08:00" })).toBeNull();
  });
});
