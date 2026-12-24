/**
 * 课表读路径查询单测(AXY-63 场景 T-14):读本人课程规则并展开指定周
 * 课程日程;桩接相邻层 @/config/db,周次换算用 domain/timetable 真实现。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { timetableCourse } from "@/db/schema";
import { listTimetableOccurrences } from "@/feature/calendar/application/usecases/timetable-queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

type CourseRow = {
  id: string;
  title: string;
  content: string | null;
  weekday: number;
  startTime: string;
  endTime: string;
  startWeek: number;
  endWeek: number;
  weekParity: string;
  firstWeekMonday: string;
};

function stubRows(rows: CourseRow[]): void {
  selectMock.mockReturnValue({
    from: () => ({ where: () => Promise.resolve(rows) }),
  } as unknown as ReturnType<typeof db.select>);
}

const row: CourseRow = {
  id: "c1",
  title: "高等数学",
  content: "场地:A101 教师:张三",
  weekday: 3,
  startTime: "08:00",
  endTime: "09:40",
  startWeek: 1,
  endWeek: 16,
  weekParity: "all",
  firstWeekMonday: "2026-09-07",
};

beforeEach(() => {
  selectMock.mockReset();
});

describe("listTimetableOccurrences:读课程规则并展开指定周", () => {
  it("第 2 周查询 → 展开该周周三课程日程(同形视图 + courseId)", async () => {
    stubRows([row]);

    const occurrences = await listTimetableOccurrences("user-1", "2026-09-14");

    expect(selectMock).toHaveBeenCalledWith(
      expect.objectContaining({ id: timetableCourse.id }),
    );
    expect(occurrences).toEqual([
      {
        id: "c1:2026-09-16",
        courseId: "c1",
        date: "2026-09-16",
        title: "高等数学",
        content: "场地:A101 教师:张三",
        startTime: "2026-09-16T08:00",
        endTime: "2026-09-16T09:40",
      },
    ]);
  });

  it("无课程规则 → 空数组", async () => {
    stubRows([]);

    await expect(
      listTimetableOccurrences("user-1", "2026-09-14"),
    ).resolves.toEqual([]);
  });
});
