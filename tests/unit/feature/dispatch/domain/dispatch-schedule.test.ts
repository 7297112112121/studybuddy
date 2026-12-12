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

  it("周期形态缺 time 一律 null(daily/weekly/monthly)", () => {
    expect(scheduleSpecToCron({ mode: "daily" })).toBeNull();
    expect(scheduleSpecToCron({ mode: "weekly" })).toBeNull();
    expect(scheduleSpecToCron({ mode: "monthly" })).toBeNull();
  });

  it("once 非法时刻字符串:折算 NaN 防御臂返回 null", () => {
    expect(
      scheduleSpecToCron({ mode: "once", onceAt: "not-a-date" }),
    ).toBeNull();
  });

  it("注册时区固定 Asia/Shanghai:UTC 深夜跨日折到北京时间次日", () => {
    // UTC 2026-12-24T16:10:00Z = 北京时间 2026-12-25 00:10
    expect(
      scheduleSpecToCron({ mode: "once", onceAt: "2026-12-24T16:10:00Z" }),
    ).toBe("10 0 25 12 *");
  });

  it("时刻正则边界:两位时分合法带拒非法", () => {
    expect(scheduleSpecToCron({ mode: "daily", time: "23:59" })).toBe(
      "59 23 * * *",
    );
    expect(scheduleSpecToCron({ mode: "daily", time: "19:05" })).toBe(
      "5 19 * * *",
    );
    expect(scheduleSpecToCron({ mode: "daily", time: "8:00" })).toBeNull();
    expect(scheduleSpecToCron({ mode: "daily", time: "08:60" })).toBeNull();
  });
});
