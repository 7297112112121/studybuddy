import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CalendarEntryView } from "@/feature/calendar/validation";
import { db } from "@/config/db";
import { calendarEntry } from "@/db/schema";

import {
  listMonthEntries,
  listWeekEntries,
} from "@/feature/calendar/application/usecases/queries";

/**
 * calendar 读路径查询单测（归属单测轨）：桩接相邻层 @/config/db 后，
 * 只证行的时间归一（DB timestamp → wire "YYYY-MM-DDTHH:MM"）、排序与
 * select 投影形状；区间重叠过滤语义归 SQL，由接口轨真依赖直调承接。
 */
vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

type DbRow = {
  id: string;
  date: string;
  title: string;
  content: string | null;
  startTime: string | null;
  endTime: string | null;
};

/** 桩定查询链：SQL 侧恒返回给定行序，过滤与排序语义由被测物承接。 */
function stubRows(rows: DbRow[]): void {
  selectMock.mockReturnValue({
    from: () => ({ where: () => Promise.resolve(rows) }),
  } as unknown as ReturnType<typeof db.select>);
}

/** 造数：DB timestamp 字符串行（"YYYY-MM-DD HH:MM:SS" 或 null）。 */
function dbRow(
  id: string,
  date: string,
  startTime: string | null,
  endTime: string | null,
): DbRow {
  return { id, date, title: `条目${id}`, content: null, startTime, endTime };
}

beforeEach(() => {
  selectMock.mockReset();
});

describe("listMonthEntries：select 投影形状（响应契约六列来源）", () => {
  it("投影恰六列且各列锚定 calendarEntry 同名字段", async () => {
    stubRows([]);

    await listMonthEntries("user-1", 2026, 12);

    const projection = selectMock.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(projection).sort()).toEqual([
      "content",
      "date",
      "endTime",
      "id",
      "startTime",
      "title",
    ]);
    expect(projection.id).toBe(calendarEntry.id);
    expect(projection.date).toBe(calendarEntry.entryDate);
    expect(projection.title).toBe(calendarEntry.title);
    expect(projection.content).toBe(calendarEntry.content);
    expect(projection.startTime).toBe(calendarEntry.startTime);
    expect(projection.endTime).toBe(calendarEntry.endTime);
  });
});

describe("listMonthEntries：查询行按日期升序输出", () => {
  it.each([
    ["2026-12-24", "2026-12-02"],
    ["2026-12-02", "2026-12-24"],
  ])("桩行输入顺序 %s → 输出按日期升序", async (first, second) => {
    stubRows([dbRow("a", first, null, null), dbRow("b", second, null, null)]);
    const entries = await listMonthEntries("user-1", 2026, 12);
    expect(entries.map((e) => e.date)).toEqual(["2026-12-02", "2026-12-24"]);
  });
});

describe("listWeekEntries：同日条目排序矩阵（周锚 2026-11-16 周一）", () => {
  it.each([
    ["2026-11-17 14:30:00", "2026-11-17 09:00:00"],
    ["2026-11-17 09:00:00", "2026-11-17 14:30:00"],
  ])(
    "桩行同日输入时间序 %s → 输出按开始日期时间升序",
    async (first, second) => {
      stubRows([
        dbRow("a", "2026-11-17", first, null),
        dbRow("b", "2026-11-17", second, "2026-11-17 10:00:00"),
      ]);
      const entries = await listWeekEntries("user-1", "2026-11-16");
      expect(entries.map((e) => e.startTime)).toEqual([
        "2026-11-17T09:00",
        "2026-11-17T14:30",
      ]);
    },
  );

  it("桩行同日开始时间相等 → 保持输入顺序", async () => {
    stubRows([
      dbRow("a", "2026-11-17", "2026-11-17 10:00:00", null),
      dbRow("b", "2026-11-17", "2026-11-17 10:00:00", null),
    ]);
    const entries = await listWeekEntries("user-1", "2026-11-16");
    expect(entries.map((e) => e.id)).toEqual(["a", "b"]);
  });

  it.each([
    [null, "2026-11-17 09:05:00"],
    ["2026-11-17 09:05:00", null],
  ])(
    "桩行同日一null一时间、输入序 %s → 输出无时间行在前",
    async (first, second) => {
      stubRows([
        dbRow("a", "2026-11-17", first, null),
        dbRow("b", "2026-11-17", second, null),
      ]);
      const entries = await listWeekEntries("user-1", "2026-11-16");
      expect(entries.map((e) => e.startTime)).toEqual([
        null,
        "2026-11-17T09:05",
      ]);
    },
  );

  it("桩行同日均无时间 → 保持输入顺序", async () => {
    stubRows([
      dbRow("a", "2026-11-17", null, null),
      dbRow("b", "2026-11-17", null, null),
    ]);
    const entries = await listWeekEntries("user-1", "2026-11-16");
    expect(entries.map((e) => e.id)).toEqual(["a", "b"]);
  });
});

describe("listWeekEntries：时间列归一（DB timestamp → wire 完整日期时间）", () => {
  it("桩行带秒与 null 混排 → 带秒截到分钟、null 保持 null", async () => {
    stubRows([
      dbRow("a", "2026-11-17", "2026-11-17 09:05:00", null),
      dbRow("b", "2026-11-18", null, "2026-11-18 21:30:00"),
    ]);
    const entries = await listWeekEntries("user-1", "2026-11-16");
    expect(entries).toEqual([
      {
        id: "a",
        date: "2026-11-17",
        title: "条目a",
        content: null,
        startTime: "2026-11-17T09:05",
        endTime: null,
      },
      {
        id: "b",
        date: "2026-11-18",
        title: "条目b",
        content: null,
        startTime: null,
        endTime: "2026-11-18T21:30",
      },
    ] satisfies CalendarEntryView[]);
  });

  it("跨日条目保持开始日期与完整起止（2026-12-20 09:00 → 2026-12-22 18:00）", async () => {
    stubRows([
      dbRow(
        "cross",
        "2026-12-20",
        "2026-12-20 09:00:00",
        "2026-12-22 18:00:00",
      ),
    ]);
    const entries = await listWeekEntries("user-1", "2026-12-21");
    expect(entries).toEqual([
      {
        id: "cross",
        date: "2026-12-20",
        title: "条目cross",
        content: null,
        startTime: "2026-12-20T09:00",
        endTime: "2026-12-22T18:00",
      },
    ]);
  });
});
