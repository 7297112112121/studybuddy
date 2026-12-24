import { beforeEach, describe, expect, it, vi } from "vitest";

import type { CalendarEntryInput } from "@/feature/calendar/validation";
import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { calendarEntry } from "@/db/schema";

import {
  createEntry,
  deleteEntry,
  updateEntry,
} from "@/feature/calendar/application/usecases/service";

/**
 * calendar 写路径 service 单测（归属单测轨）：桩接相邻层 @/config/db 后，
 * 证 values 字段映射（wire 完整日期时间 → DB timestamp）、跨日条目所属
 * 日期归一为开始日期、set/returning 投影形状与未命中守卫（NOT_FOUND）。
 */
vi.mock("@/config/db", () => ({
  db: { insert: vi.fn(), update: vi.fn(), delete: vi.fn() },
}));

const input: CalendarEntryInput = {
  date: "2026-11-17",
  title: "周会",
  content: null,
  startTime: "2026-11-17T14:00",
  endTime: "2026-11-17T15:00",
};

const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);

/** 桩定 update 链：set/returning 暴露为可观测 mock，returning 恒返回给定行序。 */
function stubUpdateReturning(rows: { id: string }[]): {
  setMock: ReturnType<typeof vi.fn>;
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const setMock = vi.fn(() => ({
    where: () => ({ returning: returningMock }),
  }));
  updateMock.mockReturnValue({
    set: setMock,
  } as unknown as ReturnType<typeof db.update>);
  return { setMock, returningMock };
}

/** 桩定 delete 链：returning 暴露为可观测 mock，恒返回给定行序。 */
function stubDeleteReturning(rows: { id: string }[]): {
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  deleteMock.mockReturnValue({
    where: () => ({ returning: returningMock }),
  } as unknown as ReturnType<typeof db.delete>);
  return { returningMock };
}

beforeEach(() => {
  insertMock.mockReset();
  updateMock.mockReset();
  deleteMock.mockReset();
});

describe("createEntry：INSERT 写入", () => {
  it("合法输入 → insert 收到 userId 与 date→entryDate、即时→timestamp 映射后的 values，读回视图转回完整日期时间", async () => {
    const returningMock = vi.fn().mockResolvedValue([
      {
        id: "entry-1",
        date: "2026-11-17",
        title: "周会",
        content: null,
        startTime: "2026-11-17 14:00:00",
        endTime: "2026-11-17 15:00:00",
      },
    ]);
    const valuesMock = vi.fn(() => ({ returning: returningMock }));
    insertMock.mockReturnValue({
      values: valuesMock,
    } as unknown as ReturnType<typeof db.insert>);
    await expect(createEntry("user-1", input)).resolves.toEqual({
      id: "entry-1",
      date: "2026-11-17",
      title: "周会",
      content: null,
      startTime: "2026-11-17T14:00",
      endTime: "2026-11-17T15:00",
    });
    expect(valuesMock).toHaveBeenCalledWith({
      userId: "user-1",
      entryDate: "2026-11-17",
      title: "周会",
      content: null,
      startTime: "2026-11-17 14:00:00",
      endTime: "2026-11-17 15:00:00",
    });
  });

  it("跨日条目 date 与开始日期不一致 → entryDate 归一为开始日期（BR-04）", async () => {
    const returningMock = vi.fn().mockResolvedValue([
      {
        id: "entry-cross",
        date: "2026-12-20",
        title: "跨日复习",
        content: null,
        startTime: "2026-12-20 09:00:00",
        endTime: "2026-12-22 18:00:00",
      },
    ]);
    const valuesMock = vi.fn(() => ({ returning: returningMock }));
    insertMock.mockReturnValue({
      values: valuesMock,
    } as unknown as ReturnType<typeof db.insert>);
    const result = await createEntry("user-1", {
      ...input,
      date: "2026-12-19",
      startTime: "2026-12-20T09:00",
      endTime: "2026-12-22T18:00",
    });
    expect(valuesMock).toHaveBeenCalledWith({
      userId: "user-1",
      entryDate: "2026-12-20",
      title: "周会",
      content: null,
      startTime: "2026-12-20 09:00:00",
      endTime: "2026-12-22 18:00:00",
    });
    expect(result.date).toBe("2026-12-20");
  });

  it("无时间条目 → entryDate 取提交 date，起止保持 null", async () => {
    const returningMock = vi.fn().mockResolvedValue([
      {
        id: "entry-untimed",
        date: "2026-12-19",
        title: "周会",
        content: null,
        startTime: null,
        endTime: null,
      },
    ]);
    const valuesMock = vi.fn(() => ({ returning: returningMock }));
    insertMock.mockReturnValue({
      values: valuesMock,
    } as unknown as ReturnType<typeof db.insert>);
    await createEntry("user-1", {
      ...input,
      date: "2026-12-19",
      startTime: null,
      endTime: null,
    });
    expect(valuesMock).toHaveBeenCalledWith({
      userId: "user-1",
      entryDate: "2026-12-19",
      title: "周会",
      content: null,
      startTime: null,
      endTime: null,
    });
  });
});

describe("updateEntry：命中更新，未命中抛未找到", () => {
  it("returning 返回命中行 → set 收完整 values 映射（含 timestamp 转换与所属日期归一）", async () => {
    const { setMock, returningMock } = stubUpdateReturning([{ id: "entry-1" }]);
    await expect(
      updateEntry("user-1", "entry-1", input),
    ).resolves.toBeUndefined();
    expect(setMock).toHaveBeenCalledWith({
      entryDate: "2026-11-17",
      title: "周会",
      content: null,
      startTime: "2026-11-17 14:00:00",
      endTime: "2026-11-17 15:00:00",
      updatedAt: expect.any(Date),
    });
    expect(returningMock).toHaveBeenCalledWith({ id: calendarEntry.id });
  });

  it("跨日条目更新 → entryDate 归一为开始日期", async () => {
    const { setMock } = stubUpdateReturning([{ id: "entry-1" }]);
    await updateEntry("user-1", "entry-1", {
      ...input,
      date: "2026-12-19",
      startTime: "2026-12-20T09:00",
      endTime: "2026-12-22T18:00",
    });
    expect(setMock).toHaveBeenCalledWith({
      entryDate: "2026-12-20",
      title: "周会",
      content: null,
      startTime: "2026-12-20 09:00:00",
      endTime: "2026-12-22 18:00:00",
      updatedAt: expect.any(Date),
    });
  });

  it("returning 为空（不存在或不属于该用户）→ 拒约 NOT_FOUND", async () => {
    stubUpdateReturning([]);
    await expect(updateEntry("user-1", "entry-1", input)).rejects.toMatchObject(
      { code: API_ERROR.NOT_FOUND },
    );
  });
});

describe("deleteEntry：命中删除，未命中抛未找到", () => {
  it("returning 返回命中行 → returning 收 { id } 投影，正常完成", async () => {
    const { returningMock } = stubDeleteReturning([{ id: "entry-1" }]);
    await expect(deleteEntry("user-1", "entry-1")).resolves.toBeUndefined();
    expect(returningMock).toHaveBeenCalledWith({ id: calendarEntry.id });
  });

  it("returning 为空（不存在或不属于该用户）→ 拒约 NOT_FOUND", async () => {
    stubDeleteReturning([]);
    await expect(deleteEntry("user-1", "entry-1")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });
});
