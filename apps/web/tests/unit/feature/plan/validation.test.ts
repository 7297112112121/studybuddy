/**
 * plan wire 契约锁定测试(锁定用例:常量字面与 wire 形状——改动即有意
 * 变更,须同步本测试):BR-1 名称门槛、收纳入参形状、视图/线性载荷复验
 * 组合。契约第 4 步已落盘,本文件为契约锁,预期绿(非实现红靶)。
 */
import { describe, expect, it } from "vitest";

import {
  planCollectInputSchema,
  planCreateInputSchema,
  planEntriesViewSchema,
  planViewSchema,
} from "@/feature/plan/validation";

describe("planCreateInputSchema:BR-1 名称门槛", () => {
  it.each([
    ["空名称", ""],
    ["51 字超限", "字".repeat(51)],
  ])("拒绝:%s", (_name, value) => {
    const result = planCreateInputSchema.safeParse({ name: value });
    expect(result.success).toBe(false);
  });

  it.each([
    ["1 字下界", "字"],
    ["50 字上界", "字".repeat(50)],
  ])("接受:%s", (_name, value) => {
    expect(planCreateInputSchema.safeParse({ name: value }).success).toBe(true);
  });
});

describe("planViewSchema:列表视图形状", () => {
  it("仅承载 id 与 name(派生区间不进列表载荷)", () => {
    const parsed = planViewSchema.safeParse({ id: "p1", name: "高数一轮" });
    expect(parsed.success).toBe(true);
  });
});

describe("planEntriesViewSchema:线性视图载荷形状", () => {
  it("空计划:range 为 null,entries 可为空数组", () => {
    const parsed = planEntriesViewSchema.safeParse({
      plan: { id: "p1", name: "高数一轮", range: null },
      entries: [],
    });
    expect(parsed.success).toBe(true);
  });

  it("成员条目:复用条目视图字段 + 定序值可空", () => {
    const parsed = planEntriesViewSchema.safeParse({
      plan: {
        id: "p1",
        name: "高数一轮",
        range: { start: "2026-12-14", end: "2026-12-20" },
      },
      entries: [
        {
          id: "e1",
          date: "2026-12-14",
          title: "章节习题",
          content: null,
          startTime: "2026-12-14T09:30",
          endTime: "2026-12-14T10:30",
          orderValue: null,
        },
        {
          id: "e2",
          date: "2026-12-15",
          title: "无时间",
          content: null,
          startTime: null,
          endTime: null,
          orderValue: 3,
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it("拒收非法日期字面(range 须真实日历日)", () => {
    const parsed = planEntriesViewSchema.safeParse({
      plan: {
        id: "p1",
        name: "高数一轮",
        range: { start: "2026-02-30", end: "2026-03-01" },
      },
      entries: [],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("planCollectInputSchema:收纳入参", () => {
  it("空 entryId 拒绝", () => {
    expect(planCollectInputSchema.safeParse({ entryId: "" }).success).toBe(
      false,
    );
  });

  it("非空 entryId 接受", () => {
    expect(planCollectInputSchema.safeParse({ entryId: "e1" }).success).toBe(
      true,
    );
  });
});
