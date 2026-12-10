/**
 * 职位域写路径服务单测(src/services/position/service):桩接相邻层
 * (@/config/db、@/position/application/usecases/queries、@/config/logger),证唯一
 * 预检与落库载荷、命中检查与缺省合并、硬删编排与留痕;落库真值归接口轨
 * 真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { position } from "@/db/schema";
import {
  findPositionById,
  rowToView,
} from "@/feature/position/application/usecases/queries";
import {
  createPosition,
  deletePosition,
  updatePosition,
} from "@/feature/position/application/usecases/service";
import { POSITION_NAME_UNIQUE_CONSTRAINT } from "@/feature/position/error";

/** 唯一冲突错误造数:Drizzle 包装形态(err 链 cause 携 sqlstate 与约束名)。 */
function uniqueViolationError(constraint: string): Error {
  return Object.assign(new Error("Failed query: insert into position"), {
    cause: Object.assign(
      new Error("duplicate key value violates unique constraint"),
      { code: "23505", constraint_name: constraint },
    ),
  });
}

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));
vi.mock("@/feature/position/application/usecases/queries", () => ({
  findPositionById: vi.fn(),
  rowToView: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const findPositionByIdMock = vi.mocked(findPositionById);
const rowToViewMock = vi.mocked(rowToView);
const infoMock = vi.mocked(logger.info);

/** 职位行造数:字段全显式,期望断言逐字对照。 */
function positionRow(
  overrides: Partial<typeof position.$inferSelect>,
): typeof position.$inferSelect {
  return {
    id: "pos-1",
    name: "前端工程师",
    basePrompt: "提示词",
    createdAt: new Date("2026-12-08T10:00:00Z"),
    updatedAt: new Date("2026-12-08T10:00:00Z"),
    ...overrides,
  };
}

beforeEach(() => {
  [selectMock, insertMock, updateMock, deleteMock].forEach((m) =>
    m.mockReset(),
  );
  findPositionByIdMock.mockReset();
  rowToViewMock.mockReset();
  infoMock.mockReset();
});

describe("createPosition 新增", () => {
  it("名称重复归一输入无效(INVALID_INPUT)且不落库", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({ limit: () => Promise.resolve([{ id: "pos-dup" }]) }),
      }),
    } as never);

    await expect(
      createPosition({ name: "前端工程师", basePrompt: "提示词" }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("新名称落库载荷逐字对照并留痕", async () => {
    const row = positionRow({ id: "pos-new" });
    const valuesMock = vi.fn(() => ({
      returning: () => Promise.resolve([row]),
    }));
    const view = {
      id: "pos-new",
      name: "前端工程师",
      basePrompt: "提示词",
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
    };
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    } as never);
    insertMock.mockReturnValueOnce({ values: valuesMock } as never);
    rowToViewMock.mockReturnValueOnce(view as never);

    const result = await createPosition(
      { name: "前端工程师", basePrompt: "提示词" },
      "admin-1",
    );

    expect(result).toEqual(view);
    // 预检查询锁定投影:只取 id 列判重
    const projection = selectMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(projection.id).toBe(position.id);
    expect(valuesMock).toHaveBeenCalledWith({
      name: "前端工程师",
      basePrompt: "提示词",
    });
    expect(rowToViewMock).toHaveBeenCalledWith(row);
    expect(infoMock).toHaveBeenCalledWith(
      { operatorId: "admin-1", positionId: "pos-new" },
      "职位新增",
    );
  });
});

describe("唯一约束并发窗口折算(预检通过后落库撞约束)", () => {
  it("create 落库撞名称唯一约束折算输入无效(INVALID_INPUT)", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    } as never);
    insertMock.mockReturnValueOnce({
      values: () => ({
        returning: () =>
          Promise.reject(uniqueViolationError(POSITION_NAME_UNIQUE_CONSTRAINT)),
      }),
    } as never);

    await expect(
      createPosition({ name: "前端工程师", basePrompt: "提示词" }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
  });

  it("create 落库异源异常原样上抛(不折算)", async () => {
    const foreign = uniqueViolationError("unrelated_table_pkey");
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    } as never);
    insertMock.mockReturnValueOnce({
      values: () => ({ returning: () => Promise.reject(foreign) }),
    } as never);

    // 原样上抛:错误对象同一性(不折算为 ApiError)
    await expect(
      createPosition({ name: "前端工程师", basePrompt: "提示词" }, "admin-1"),
    ).rejects.toBe(foreign);
  });

  it("update 落库撞名称唯一约束折算输入无效(INVALID_INPUT)", async () => {
    findPositionByIdMock.mockResolvedValue(positionRow({ name: "旧名" }));
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    } as never);
    updateMock.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: () =>
            Promise.reject(
              uniqueViolationError(POSITION_NAME_UNIQUE_CONSTRAINT),
            ),
        }),
      }),
    } as never);

    await expect(
      updatePosition("pos-1", { name: "新名" }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
  });
});

describe("updatePosition 修改", () => {
  it("行未命中归一未找到(NOT_FOUND)", async () => {
    findPositionByIdMock.mockResolvedValue(undefined);

    await expect(
      updatePosition("pos-1", { name: "新名" }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });

  it("改名撞他行归一输入无效(INVALID_INPUT)且不更新", async () => {
    findPositionByIdMock.mockResolvedValue(positionRow({ name: "旧名" }));
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({ limit: () => Promise.resolve([{ id: "pos-2" }]) }),
      }),
    } as never);

    await expect(
      updatePosition("pos-1", { name: "撞名" }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("改名排除自身通过且缺省合并(仅提交字段参与合并)", async () => {
    const row = positionRow({ name: "同名", basePrompt: "旧提示词" });
    const updated = positionRow({
      name: "同名",
      basePrompt: "旧提示词",
      updatedAt: new Date("2026-12-09T00:00:00Z"),
    });
    const whereMock = vi.fn(() => ({
      returning: () => Promise.resolve([updated]),
    }));
    const setMock = vi.fn(() => ({ where: whereMock }));
    const view = { id: "pos-1", name: "同名" };
    findPositionByIdMock.mockResolvedValue(row);
    updateMock.mockReturnValueOnce({ set: setMock } as never);
    rowToViewMock.mockReturnValueOnce(view as never);

    const result = await updatePosition("pos-1", { name: "同名" }, "admin-1");

    expect(result).toEqual(view);
    // 命中行与入参同名,排除自身不触发预检
    expect(selectMock).not.toHaveBeenCalled();
    expect(setMock).toHaveBeenCalledWith({
      name: "同名",
      basePrompt: "旧提示词",
      updatedAt: expect.any(Date),
    });
    expect(whereMock).toHaveBeenCalledWith(eq(position.id, "pos-1"));
    expect(rowToViewMock).toHaveBeenCalledWith(updated);
    expect(infoMock).toHaveBeenCalledWith(
      { operatorId: "admin-1", positionId: "pos-1" },
      "职位修改",
    );
  });
});

describe("deletePosition 删除", () => {
  it("行未命中归一未找到(NOT_FOUND)", async () => {
    findPositionByIdMock.mockResolvedValue(undefined);

    await expect(deletePosition("pos-404", "admin-1")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("命中行硬删并留痕(操作者、对象)", async () => {
    const row = positionRow({});
    const whereMock = vi.fn().mockResolvedValue(undefined);
    findPositionByIdMock.mockResolvedValue(row);
    deleteMock.mockReturnValueOnce({ where: whereMock } as never);

    await expect(deletePosition("pos-1", "admin-1")).resolves.toBeUndefined();

    expect(deleteMock).toHaveBeenCalledWith(position);
    expect(whereMock).toHaveBeenCalledWith(eq(position.id, "pos-1"));
    expect(infoMock).toHaveBeenCalledWith(
      {
        operatorId: "admin-1",
        positionId: "pos-1",
        positionName: "前端工程师",
      },
      "职位删除",
    );
  });
});
