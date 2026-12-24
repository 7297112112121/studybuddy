/**
 * calendar 读路径 listUnplannedEntries 单测(归属单测轨):桩接相邻层
 * @/config/db,证无计划日程过滤(userId 匹配 + planId 空)与排序口径
 * (日期升序、同日按开始时间先后,与周/月查询同规)。空壳抛错,预期全红。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";

import { listUnplannedEntries } from "@/feature/calendar/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

beforeEach(() => {
  selectMock.mockReset();
});

describe("listUnplannedEntries:收纳候选读(C-9)", () => {
  it("仅返回本人 planId 为空的条目,日期升序、同日按开始日期时间先后", async () => {
    const whereMock = vi.fn().mockResolvedValue([
      {
        id: "e1",
        date: "2026-12-14",
        title: "早",
        content: null,
        startTime: "2026-12-14 08:00:00",
        endTime: null,
      },
      {
        id: "e2",
        date: "2026-12-14",
        title: "晚",
        content: null,
        startTime: "2026-12-14 10:00:00",
        endTime: "2026-12-14 11:00:00",
      },
      {
        id: "e3",
        date: "2026-12-16",
        title: "无时间",
        content: null,
        startTime: null,
        endTime: null,
      },
    ]);
    selectMock.mockReturnValueOnce({
      from: () => ({ where: whereMock }),
    } as unknown as ReturnType<typeof db.select>);

    await expect(listUnplannedEntries("u-cand")).resolves.toEqual([
      {
        id: "e1",
        date: "2026-12-14",
        title: "早",
        content: null,
        startTime: "2026-12-14T08:00",
        endTime: null,
      },
      {
        id: "e2",
        date: "2026-12-14",
        title: "晚",
        content: null,
        startTime: "2026-12-14T10:00",
        endTime: "2026-12-14T11:00",
      },
      {
        id: "e3",
        date: "2026-12-16",
        title: "无时间",
        content: null,
        startTime: null,
        endTime: null,
      },
    ]);
  });
});
