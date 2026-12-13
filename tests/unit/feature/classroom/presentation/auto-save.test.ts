/**
 * 静默保存控制器单测:防抖合并、flush 直通与挂起取消。时序以手工排程桩
 * 构造(手工控阀,禁真实时延依赖——单元测试纪律)。
 */
import { describe, expect, it, vi } from "vitest";

import { createAutoSaveController } from "@/feature/classroom/presentation/auto-save";

/** 手工排程桩:记录 (fn, ms),测试手动触发;cancel 句柄可摘除挂起项。 */
function manualSchedule() {
  const pending = new Map<number, { fn: () => void; ms: number }>();
  let nextId = 1;
  const schedule = vi.fn((fn: () => void, ms: number) => {
    const id = nextId++;
    pending.set(id, { fn, ms });
    return () => pending.delete(id);
  });
  /** 触发最早挂起项(测试断言 ms 后手动放行)。 */
  const fireOldest = () => {
    const oldest = [...pending.entries()].sort((a, b) => a[0] - b[0])[0];
    if (!oldest) return;
    pending.delete(oldest[0]);
    oldest[1].fn();
  };
  const pendingCount = () => pending.size;
  const lastMs = () => [...pending.values()].at(-1)?.ms;
  return { schedule, fireOldest, pendingCount, lastMs };
}

describe("静默保存控制器(防抖+flush)", () => {
  it("notifyEdit 后不立即触发,排程延迟为 delayMs", async () => {
    const timer = manualSchedule();
    const trigger = vi.fn().mockResolvedValue(true);
    const controller = createAutoSaveController({
      trigger,
      delayMs: 1500,
      schedule: timer.schedule,
    });

    controller.notifyEdit();

    expect(trigger).not.toHaveBeenCalled();
    expect(timer.pendingCount()).toBe(1);
    expect(timer.lastMs()).toBe(1500);
  });

  it("连续多次 notifyEdit 合并为一次触发(防抖去抖)", () => {
    const timer = manualSchedule();
    const trigger = vi.fn().mockResolvedValue(true);
    const controller = createAutoSaveController({
      trigger,
      delayMs: 1500,
      schedule: timer.schedule,
    });

    controller.notifyEdit();
    controller.notifyEdit();
    controller.notifyEdit();

    expect(timer.pendingCount()).toBe(1);
  });

  it("到点触发且保存成功", () => {
    const timer = manualSchedule();
    const trigger = vi.fn().mockResolvedValue(true);
    const controller = createAutoSaveController({
      trigger,
      delayMs: 1500,
      schedule: timer.schedule,
    });

    controller.notifyEdit();
    timer.fireOldest();

    expect(trigger).toHaveBeenCalledTimes(1);
  });

  it("flush 立即触发并透传结果,同时取消挂起的防抖项", async () => {
    const timer = manualSchedule();
    const trigger = vi.fn().mockResolvedValue(false);
    const controller = createAutoSaveController({
      trigger,
      delayMs: 1500,
      schedule: timer.schedule,
    });

    controller.notifyEdit();
    const result = await controller.flush();

    expect(result).toBe(false);
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(timer.pendingCount()).toBe(0);
  });

  it("flush 无挂起项:不抛错且透传结果", async () => {
    const timer = manualSchedule();
    const trigger = vi.fn().mockResolvedValue(true);
    const controller = createAutoSaveController({
      trigger,
      delayMs: 1500,
      schedule: timer.schedule,
    });

    await expect(controller.flush()).resolves.toBe(true);
    expect(trigger).toHaveBeenCalledTimes(1);
  });

  it("flush 后仍可 notifyEdit 重新排程", () => {
    const timer = manualSchedule();
    const trigger = vi.fn().mockResolvedValue(true);
    const controller = createAutoSaveController({
      trigger,
      delayMs: 1500,
      schedule: timer.schedule,
    });

    controller.notifyEdit();
    timer.fireOldest();
    controller.notifyEdit();

    expect(timer.pendingCount()).toBe(1);
  });
});
