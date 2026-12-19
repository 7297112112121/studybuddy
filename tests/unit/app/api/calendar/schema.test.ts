import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import { calendarEntry } from "@/db/schema";
import {
  calendarEntriesQuerySchema,
  calendarEntryInputSchema,
} from "@/feature/calendar/validation";
import {
  formatYearMonth,
  isValidDateTimeString,
  parseYearMonth,
} from "@/feature/calendar/validation";

/**
 * calendar 表定义与条目入参契约单测（AXY-22 design「数据模型」「契约」节）。
 * 表定义在 src/db,zod 契约在 src/feature/calendar/validation(校验单一真源)。
 * 断言值逐字取自 tasks.md Task 2「失败测试」行。
 */

/** 取 safeParse 失败 issues 的快捷断言（zod message 即 i18n key）。 */
function issuesOf(input: unknown) {
  const result = calendarEntryInputSchema.safeParse(input);
  expect(result.success).toBe(false);
  return result.error!.issues;
}

function hasIssue(
  issues: { path: PropertyKey[]; message: string }[],
  field: string,
  message: string,
): boolean {
  return issues.some((i) => i.path.includes(field) && i.message === message);
}

/** 合法基线入参（不带时间形态）。 */
const validBase = {
  date: "2026-11-17",
  title: "高数复习",
  content: null,
  startTime: null,
  endTime: null,
} as const;

describe("calendarEntry 表定义", () => {
  const config = getTableConfig(calendarEntry);

  it("表名为 calendar_entry，列集恰为 11 列（snake_case 烘焙，AXY-40 增 plan_id/order_value）", () => {
    expect(config.name).toBe("calendar_entry");
    const names = config.columns.map((c) => c.name).sort();
    expect(names).toEqual([
      "content",
      "created_at",
      "end_time",
      "entry_date",
      "id",
      "order_value",
      "plan_id",
      "start_time",
      "title",
      "updated_at",
      "user_id",
    ]);
  });

  it("可空性：userId/entryDate/title/createdAt/updatedAt notNull，content/startTime/endTime 可空", () => {
    const byName = Object.fromEntries(config.columns.map((c) => [c.name, c]));
    for (const col of ["id", "user_id", "entry_date", "title"]) {
      expect(byName[col]?.notNull, col).toBe(true);
    }
    expect(byName["content"]?.notNull).toBe(false);
    expect(byName["start_time"]?.notNull).toBe(false);
    expect(byName["end_time"]?.notNull).toBe(false);
  });

  it("索引 calendar_entry_user_date 为 (user_id, entry_date) 双列", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === "calendar_entry_user_date",
    );
    expect(idx).toBeDefined();
    const idxCols = idx!.config.columns.map((c) =>
      // 1.0 RC：索引列包装为 config 对象或列实例，取列名归一
      "name" in c ? c.name : (c as { column: { name: string } }).column.name,
    );
    expect(idxCols).toEqual(["user_id", "entry_date"]);
  });

  it("索引 calendar_entry_user_plan 为 (user_id, plan_id) 双列（AXY-40）", () => {
    const idx = config.indexes.find(
      (i) => i.config.name === "calendar_entry_user_plan",
    );
    expect(idx).toBeDefined();
    const idxCols = idx!.config.columns.map((c) =>
      "name" in c ? c.name : (c as { column: { name: string } }).column.name,
    );
    expect(idxCols).toEqual(["user_id", "plan_id"]);
  });

  it("时间戳列均为 timestamptz（withTimezone）", () => {
    const byName = Object.fromEntries(config.columns.map((c) => [c.name, c]));
    expect(byName["created_at"]?.getSQLType()).toBe("timestamp with time zone");
    expect(byName["updated_at"]?.getSQLType()).toBe("timestamp with time zone");
  });

  it("起止列升级为无时区 timestamp(0)（AXY-52 D-01）", () => {
    const byName = Object.fromEntries(config.columns.map((c) => [c.name, c]));
    expect(byName["start_time"]?.getSQLType()).toBe("timestamp(0)");
    expect(byName["end_time"]?.getSQLType()).toBe("timestamp(0)");
  });

  it("无 DB 级 FK（跨模块引用按 barrel 裁决不建外键）", () => {
    expect(config.foreignKeys ?? []).toHaveLength(0);
  });
});

describe("isValidDateTimeString：YYYY-MM-DDTHH:MM 分钟粒度", () => {
  it.each([
    "2026-11-17T00:00",
    "2026-11-17T09:05",
    "2026-12-20T23:59",
    "2028-02-29T12:30",
  ])("接受 %s", (value) => {
    expect(isValidDateTimeString(value)).toBe(true);
  });

  it.each([
    "2026-11-17",
    "2026-11-17 09:05",
    "2026-11-17T24:00",
    "2026-11-17T7:00",
    "2026-11-17T14:0",
    "2026-11-17T14:00:00",
    "2026-02-30T09:00",
    "2026-13-01T09:00",
    "",
  ])("拒收 %s", (value) => {
    expect(isValidDateTimeString(value)).toBe(false);
  });
});

describe("calendarEntryInputSchema：title 规则（E-01/F-01）", () => {
  it("title 留空 → calendar.error.titleRequired", () => {
    const issues = issuesOf({ ...validBase, title: "" });
    expect(hasIssue(issues, "title", "calendar.error.titleRequired")).toBe(
      true,
    );
  });

  it("title 51 字 → calendar.error.titleTooLong；50 字通过", () => {
    const issues = issuesOf({ ...validBase, title: "x".repeat(51) });
    expect(hasIssue(issues, "title", "calendar.error.titleTooLong")).toBe(true);
    expect(() =>
      calendarEntryInputSchema.parse({ ...validBase, title: "x".repeat(50) }),
    ).not.toThrow();
  });
});

describe("calendarEntryInputSchema：content 规则", () => {
  it("content 2001 字 → calendar.error.contentTooLong；2000 字通过", () => {
    const issues = issuesOf({ ...validBase, content: "x".repeat(2001) });
    expect(hasIssue(issues, "content", "calendar.error.contentTooLong")).toBe(
      true,
    );
    expect(() =>
      calendarEntryInputSchema.parse({
        ...validBase,
        content: "x".repeat(2000),
      }),
    ).not.toThrow();
  });

  it("content null（未填写）通过", () => {
    expect(() =>
      calendarEntryInputSchema.parse({ ...validBase, content: null }),
    ).not.toThrow();
  });
});

describe("calendarEntryInputSchema：时间规则（AXY-52 BR-01~BR-03）", () => {
  it.each(["24:00", "7:00", "14:0", "2026-11-17", "2026-02-30T09:00"])(
    "非法日期时间 %s → calendar.error.invalidTime",
    (t) => {
      const issues = issuesOf({ ...validBase, startTime: t });
      expect(hasIssue(issues, "startTime", "calendar.error.invalidTime")).toBe(
        true,
      );
    },
  );

  it.each([
    ["2026-11-17T14:00", "2026-11-17T15:30"],
    ["2026-12-20T09:00", "2026-12-22T18:00"],
    ["2026-12-31T22:00", "2027-01-01T02:00"],
    [null, null],
  ])("合法组合 startTime=%s, endTime=%s 通过(双 null 或双非 null)", (s, e) => {
    expect(() =>
      calendarEntryInputSchema.parse({
        ...validBase,
        startTime: s,
        endTime: e,
      }),
    ).not.toThrow();
  });

  it("refine#3(AXY-34 BR-09)：仅开始(2026-11-17T14:00, null) → endTime 报 calendar.error.endTimeRequired", () => {
    const issues = issuesOf({
      ...validBase,
      startTime: "2026-11-17T14:00",
      endTime: null,
    });
    expect(hasIssue(issues, "endTime", "calendar.error.endTimeRequired")).toBe(
      true,
    );
  });

  it("refine#3(AXY-34 BR-09)：仅结束(null, 2026-11-17T14:00) → endTime 报 calendar.error.endTimeRequired", () => {
    const issues = issuesOf({
      ...validBase,
      startTime: null,
      endTime: "2026-11-17T14:00",
    });
    expect(hasIssue(issues, "endTime", "calendar.error.endTimeRequired")).toBe(
      true,
    );
  });

  it("date '2026-02-30'（不存在日历日）→ calendar.error.invalidDate", () => {
    const issues = issuesOf({ ...validBase, date: "2026-02-30" });
    expect(hasIssue(issues, "date", "calendar.error.invalidDate")).toBe(true);
  });

  it("refine#1：开始留空而结束有值 → endTime 报 calendar.error.endTimeAfterStart", () => {
    const issues = issuesOf({
      ...validBase,
      startTime: null,
      endTime: "2026-11-17T14:00",
    });
    expect(
      hasIssue(issues, "endTime", "calendar.error.endTimeAfterStart"),
    ).toBe(true);
  });

  it.each([
    ["2026-11-17T14:00", "2026-11-17T14:00"],
    ["2026-11-17T14:00", "2026-11-17T13:59"],
    ["2026-12-21T09:00", "2026-12-20T23:59"],
  ])(
    "refine#2：结束 %s 不晚于开始 %s → calendar.error.endTimeAfterStart",
    (s, e) => {
      const issues = issuesOf({ ...validBase, startTime: s, endTime: e });
      expect(
        hasIssue(issues, "endTime", "calendar.error.endTimeAfterStart"),
      ).toBe(true);
    },
  );
});

describe("parseYearMonth / formatYearMonth：年月 wire 格式", () => {
  it("formatYearMonth 零填充月份", () => {
    expect(formatYearMonth(2026, 3)).toBe("2026-03");
  });

  it("parseYearMonth 接受真实年月并解析为数字对，undefined 拒收", () => {
    expect(parseYearMonth("2026-11")).toEqual({ year: 2026, month: 11 });
    expect(parseYearMonth(undefined)).toBeNull();
  });

  it.each(["2026-13", "2026-00", "26-11", "2026-1", "2026-111", ""])(
    "parseYearMonth 拒收 %s",
    (raw) => {
      expect(parseYearMonth(raw)).toBeNull();
    },
  );
});

describe("calendarEntriesQuerySchema：月度分支", () => {
  it("合法 month 输出解析后的年月数字对", () => {
    const result = calendarEntriesQuerySchema.parse({
      view: "month",
      month: "2026-11",
    });
    expect(result).toEqual({
      view: "month",
      month: { year: 2026, month: 11 },
    });
  });

  it.each(["2026-13", "26-11", ""])("非法 month %s 拒收", (raw) => {
    const result = calendarEntriesQuerySchema.safeParse({
      view: "month",
      month: raw,
    });
    expect(result.success).toBe(false);
  });
});
