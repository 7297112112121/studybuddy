/**
 * calendar 契约扩展锁定测试(锁定用例——改动即有意变更,须同步本测试):
 * C-9 scope=unplanned 第三查询变体,C-10 创建/更新契约分形(创建承载
 * planId+orderValue,更新仅 orderValue,归属变更不经 PUT 通道)。
 * 契约第 4 步已落盘,本文件为契约锁,预期绿(非实现红靶)。
 */
import { describe, expect, it } from "vitest";

import {
  calendarEntriesQuerySchema,
  calendarEntryCreateInputSchema,
  calendarEntryUpdateInputSchema,
} from "@/feature/calendar/validation";

const BASE_ENTRY = {
  date: "2026-12-14",
  title: "章节习题",
  content: null,
  startTime: null,
  endTime: null,
};

describe("calendarEntriesQuerySchema:C-9 第三变体", () => {
  it("接受 scope=unplanned(收纳候选)", () => {
    expect(
      calendarEntriesQuerySchema.safeParse({ scope: "unplanned" }).success,
    ).toBe(true);
  });

  it("拒收未知 scope 值", () => {
    expect(calendarEntriesQuerySchema.safeParse({ scope: "all" }).success).toBe(
      false,
    );
  });

  it("既有周锚变体不受影响", () => {
    expect(
      calendarEntriesQuerySchema.safeParse({ week: "2026-12-14" }).success,
    ).toBe(true);
  });
});

describe("calendarEntryCreateInputSchema:C-10 创建通道", () => {
  it("无计划直建:缺省 planId/orderValue 接受", () => {
    expect(calendarEntryCreateInputSchema.safeParse(BASE_ENTRY).success).toBe(
      true,
    );
  });

  it("计划内新建:planId(uuid)+orderValue 接受", () => {
    expect(
      calendarEntryCreateInputSchema.safeParse({
        ...BASE_ENTRY,
        planId: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
        orderValue: 2,
      }).success,
    ).toBe(true);
  });

  it("planId 非 uuid 拒绝", () => {
    expect(
      calendarEntryCreateInputSchema.safeParse({
        ...BASE_ENTRY,
        planId: "not-uuid",
      }).success,
    ).toBe(false);
  });
});

describe("calendarEntryUpdateInputSchema:C-10 更新通道收口", () => {
  it("orderValue 更新(含 null 清空)接受", () => {
    expect(
      calendarEntryUpdateInputSchema.safeParse({
        ...BASE_ENTRY,
        orderValue: null,
      }).success,
    ).toBe(true);
    expect(
      calendarEntryUpdateInputSchema.safeParse({ ...BASE_ENTRY, orderValue: 4 })
        .success,
    ).toBe(true);
  });

  it("更新载荷携带 planId 被剥除(堵住 PUT 换绑通道,BR-2)", () => {
    const parsed = calendarEntryUpdateInputSchema.safeParse({
      ...BASE_ENTRY,
      planId: "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect("planId" in parsed.data).toBe(false);
    }
  });
});
