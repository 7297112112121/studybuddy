/**
 * 课堂草稿用例层测试(读/写路径,DB 相邻层以链式假体承接):读无行→null、
 * 有行→wire 视图映射、单行检索形态;写路径 UPSERT 覆盖参数。DB 真实链路
 * 归接口轨(classroom-draft.test.ts)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { classroomDraft } from "@/db/schema";
import { getClassroomDraft } from "@/feature/classroom/application/usecases/queries";
import { saveClassroomDraft } from "@/feature/classroom/application/usecases/service";

const dbState = vi.hoisted(() => ({
  rows: [] as Array<Record<string, unknown>>,
  writes: [] as Array<{ values: unknown; conflict: unknown }>,
}));

const queryChain = vi.hoisted(() => ({
  from: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(async () => dbState.rows),
}));

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(() => {
      queryChain.from.mockReset().mockReturnThis();
      queryChain.where.mockReset().mockReturnThis();
      queryChain.limit.mockReset().mockImplementation(async () => dbState.rows);
      return queryChain;
    }),
    insert: vi.fn(() => ({
      values: (values: unknown) => ({
        onConflictDoUpdate: async (conflict: unknown) => {
          dbState.writes.push({ values, conflict });
        },
      }),
    })),
  },
}));

describe("getClassroomDraft 读路径", () => {
  beforeEach(() => {
    dbState.rows = [];
  });

  it("无行返回 null(空态判定锚记录不存在)", async () => {
    expect(await getClassroomDraft("u1")).toBeNull();
  });

  it("有行映射 wire 视图:content/language 透传,updatedAt 转 ISO 字符串", async () => {
    dbState.rows = [
      {
        userId: "u1",
        content: "print(1)",
        language: "java",
        updatedAt: new Date("2026-12-13T00:00:00.000Z"),
      },
    ];

    expect(await getClassroomDraft("u1")).toEqual({
      content: "print(1)",
      language: "java",
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
  });

  it("单行检索:草稿表 from、userId 过滤、limit(1)", async () => {
    dbState.rows = [];
    await getClassroomDraft("u1");

    expect(queryChain.from).toHaveBeenCalledWith(classroomDraft);
    expect(queryChain.limit).toHaveBeenCalledWith(1);
    expect(queryChain.where).toHaveBeenCalledTimes(1);
  });
});

describe("saveClassroomDraft 写路径", () => {
  beforeEach(() => {
    dbState.writes = [];
  });

  it("UPSERT 覆盖写入:values 全列,onConflict 以 userId 为目标全列覆盖", async () => {
    await saveClassroomDraft("u1", { content: "x=1", language: "cpp" });

    const write = dbState.writes[0];
    expect(write).toBeDefined();
    expect(write.values).toEqual({
      userId: "u1",
      content: "x=1",
      language: "cpp",
      updatedAt: expect.any(Date),
    });
    expect(write.conflict).toEqual({
      target: expect.anything(),
      set: {
        content: "x=1",
        language: "cpp",
        updatedAt: expect.any(Date),
      },
    });
  });

  it("同次写入 values 与 onConflict set 共享同一 updatedAt 实例(原子覆盖)", async () => {
    await saveClassroomDraft("u1", { content: "x=2", language: "python" });

    const write = dbState.writes[0];
    const values = write.values as { updatedAt: Date };
    const conflict = write.conflict as { set: { updatedAt: Date } };
    expect(conflict.set.updatedAt).toBe(values.updatedAt);
  });
});
