/**
 * 课堂代码用例层测试(读/写/新建/指针,DB 相邻层以链式假体承接):列表
 * 视图映射、重名唯一冲突抛域码、按份读写、指针归属校验。DB 真实链路归
 * 接口轨(classroom-codes.test.ts)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, API_ERROR } from "@/config/error";
import { CLASSROOM_CODE_NAME_DUPLICATE } from "@/feature/classroom/error";
import {
  getClassroomCode,
  listClassroomCodes,
} from "@/feature/classroom/application/usecases/queries";
import {
  createClassroomCode,
  saveClassroomCode,
  updateLastOpenedCode,
} from "@/feature/classroom/application/usecases/service";

const dbState = vi.hoisted(() => ({
  selectQueue: [] as unknown[][],
  insertedValues: null as unknown,
  insertReturn: [] as unknown[],
  updatedSet: null as unknown,
  updatedReturn: [] as unknown[],
}));

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(() => {
      const rows = dbState.selectQueue.shift() ?? [];
      return {
        from: () => ({
          where: () => ({
            orderBy: () => ({
              limit: async () => rows,
            }),
            limit: async () => rows,
          }),
          limit: async () => rows,
        }),
      };
    }),
    insert: vi.fn(() => ({
      values: (values: unknown) => ({
        onConflictDoUpdate: async () => undefined,
        returning: async () => {
          dbState.insertedValues = values;
          return dbState.insertReturn;
        },
      }),
    })),
    update: vi.fn(() => ({
      set: (set: unknown) => ({
        where: () => ({
          returning: async () => {
            dbState.updatedSet = set;
            return dbState.updatedReturn;
          },
        }),
      }),
    })),
  },
}));

/** 课堂代码行造数(裸行形态,与库列同构)。 */
function codeRow(overrides?: Record<string, unknown>) {
  return {
    id: "c1",
    userId: "u1",
    name: "排序练习",
    content: null,
    language: "python",
    createdAt: new Date("2026-12-13T00:00:00.000Z"),
    updatedAt: new Date("2026-12-13T00:00:00.000Z"),
    ...overrides,
  };
}

beforeEach(() => {
  dbState.selectQueue = [];
  dbState.insertedValues = null;
  dbState.insertReturn = [];
  dbState.updatedSet = null;
  dbState.updatedReturn = [];
});

describe("listClassroomCodes 列表读路径", () => {
  it("名下无代码且无状态行:空列表视图,指针为 null(空态判定锚名下无任何代码)", async () => {
    dbState.selectQueue = [[], []];

    const view = await listClassroomCodes("u1");

    expect(view).toEqual({ items: [], lastOpenedCodeId: null });
  });

  it("有代码与状态行:items 映射列表项(updatedAt 转 ISO),指针透传", async () => {
    dbState.selectQueue = [
      [codeRow({ id: "c1" }), codeRow({ id: "c2", name: "链表反转" })],
      [{ userId: "u1", lastOpenedCodeId: "c2" }],
    ];

    const view = await listClassroomCodes("u1");

    expect(view.items).toEqual([
      {
        id: "c1",
        name: "排序练习",
        language: "python",
        updatedAt: "2026-12-13T00:00:00.000Z",
      },
      {
        id: "c2",
        name: "链表反转",
        language: "python",
        updatedAt: "2026-12-13T00:00:00.000Z",
      },
    ]);
    expect(view.lastOpenedCodeId).toBe("c2");
  });

  it("有代码但无状态行:指针为 null(恢复时回落第一份)", async () => {
    dbState.selectQueue = [[codeRow()], []];

    const view = await listClassroomCodes("u1");

    expect(view.lastOpenedCodeId).toBeNull();
  });
});

describe("createClassroomCode 新建写路径", () => {
  it("名下已有同名(忽略首尾空白后精确比较):抛唯一冲突域码", async () => {
    dbState.selectQueue = [[codeRow({ name: "排序练习" })]];

    const error = await createClassroomCode("u1", {
      name: "排序练习",
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(CLASSROOM_CODE_NAME_DUPLICATE);
  });

  it("无重名:插入初始形态行(空内容、默认语言 python),返回视图", async () => {
    dbState.selectQueue = [[]];
    dbState.insertReturn = [codeRow({ id: "c9", name: "新代码" })];

    const view = await createClassroomCode("u1", { name: "新代码" });

    expect(dbState.insertedValues).toMatchObject({
      userId: "u1",
      name: "新代码",
      content: null,
      language: "python",
    });
    expect(view).toEqual({
      id: "c9",
      name: "新代码",
      content: null,
      language: "python",
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
  });
});

describe("getClassroomCode 按份读路径", () => {
  it("无行或非本人份:抛未找到(NOT_FOUND)", async () => {
    dbState.selectQueue = [[]];

    const error = await getClassroomCode("u1", "missing").catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(API_ERROR.NOT_FOUND);
  });

  it("有行:返回按份视图(content 可空透传)", async () => {
    dbState.selectQueue = [
      [codeRow({ content: "print(1)", language: "java" })],
    ];

    const view = await getClassroomCode("u1", "c1");

    expect(view).toEqual({
      id: "c1",
      name: "排序练习",
      content: "print(1)",
      language: "java",
      updatedAt: "2026-12-13T00:00:00.000Z",
    });
  });
});

describe("saveClassroomCode 按份写路径", () => {
  it("目标份不存在或非本人:抛未找到(NOT_FOUND),原数据未动", async () => {
    dbState.updatedReturn = [];

    const error = await saveClassroomCode("u1", "missing", {
      content: "x=1",
      language: "cpp",
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(API_ERROR.NOT_FOUND);
    expect(dbState.updatedReturn).toHaveLength(0);
  });

  it("目标份在位:覆盖写入内容与语言(返回值无载荷形态)", async () => {
    dbState.updatedReturn = [codeRow()];

    await expect(
      saveClassroomCode("u1", "c1", { content: "x=1", language: "cpp" }),
    ).resolves.toBeUndefined();
    expect(dbState.updatedSet).toMatchObject({
      content: "x=1",
      language: "cpp",
    });
  });
});

describe("updateLastOpenedCode 指针写路径", () => {
  it("指针指向不存在或非本人份:抛未找到(NOT_FOUND)", async () => {
    dbState.selectQueue = [[]];

    const error = await updateLastOpenedCode("u1", "missing").catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(API_ERROR.NOT_FOUND);
  });

  it("指针指向本人份:写入指针(返回值无载荷形态)", async () => {
    dbState.selectQueue = [[codeRow()]];

    await expect(updateLastOpenedCode("u1", "c1")).resolves.toBeUndefined();
  });

  it("空指针:清除指针不校验归属(返回值无载荷形态)", async () => {
    await expect(updateLastOpenedCode("u1", null)).resolves.toBeUndefined();
    expect(dbState.selectQueue).toHaveLength(0);
  });
});
