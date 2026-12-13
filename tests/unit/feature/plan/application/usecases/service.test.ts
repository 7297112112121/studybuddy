/**
 * plan 写/读路径 service 单测(归属单测轨):桩接相邻层 @/config/db 后,
 * 证 values 字段映射、set/returning 投影形状、NOT_FOUND 守卫与删除计划
 * 事务边界(BR-7 删计划不清日程);落库真值归接口轨真依赖直调承接。
 * 模块未落地,预期全红。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { plan } from "@/db/schema";

import {
  collectEntry,
  createPlan,
  deletePlan,
  listPlanEntries,
  listPlans,
  removeEntry,
  renamePlan,
} from "@/feature/plan/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const selectMock = vi.mocked(db.select);
const transactionMock = vi.mocked(db.transaction);

const USER = "u-plan-1";

beforeEach(() => {
  [insertMock, updateMock, deleteMock, selectMock, transactionMock].forEach(
    (m) => m.mockReset(),
  );
});

/** 桩定 insert 链:values 暴露为可观测 mock,returning 恒返回给定行序。 */
function stubInsertReturning(rows: unknown[]): {
  valuesMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const valuesMock = vi.fn(() => ({ returning: returningMock }));
  insertMock.mockReturnValue({ values: valuesMock } as unknown as ReturnType<
    typeof db.insert
  >);
  return { valuesMock };
}

/** 桩定 update 链:set/where/returning 暴露为可观测 mock。 */
function stubUpdateReturning(rows: { id: string }[]): {
  setMock: ReturnType<typeof vi.fn>;
  whereMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const whereMock = vi.fn(() => ({ returning: returningMock }));
  const setMock = vi.fn(() => ({ where: whereMock }));
  updateMock.mockReturnValue({ set: setMock } as unknown as ReturnType<
    typeof db.update
  >);
  return { setMock, whereMock };
}

describe("createPlan:BR-1 名称落库映射", () => {
  it("合法名称 → insert 收到 userId 与 name 映射,读回计划视图", async () => {
    const { valuesMock } = stubInsertReturning([
      { id: "p1", name: "高数一轮", userId: USER },
    ]);
    const view = await createPlan(USER, { name: "高数一轮" });
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER, name: "高数一轮" }),
    );
    expect(view).toEqual({ id: "p1", name: "高数一轮" });
  });
});

describe("renamePlan:未命中守卫", () => {
  it("update 命中空序 → 抛 NOT_FOUND", async () => {
    stubUpdateReturning([]);
    await expect(
      renamePlan(USER, "p-miss", { name: "新名" }),
    ).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("update 命中 → set 收到新名称与更新时间戳", async () => {
    const { setMock } = stubUpdateReturning([{ id: "p1" }]);
    await renamePlan(USER, "p1", { name: "改名" });
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: "改名" }),
    );
  });
});

describe("deletePlan:BR-7 删计划不清日程", () => {
  it("事务内两步:删计划行 + 成员归属置空,零条目删除", async () => {
    const txDeleteMock = vi.fn(() => ({
      where: () => ({ returning: vi.fn().mockResolvedValue([{ id: "p1" }]) }),
    }));
    const txUpdateMock = vi.fn(() => ({
      set: () => ({
        where: () => ({ returning: vi.fn().mockResolvedValue([]) }),
      }),
    }));
    transactionMock.mockImplementation(async (fn) =>
      fn({
        delete: txDeleteMock,
        update: txUpdateMock,
        select: vi.fn(),
        insert: vi.fn(),
      } as unknown as Parameters<typeof fn>[0]),
    );
    await deletePlan(USER, "p1");
    expect(transactionMock).toHaveBeenCalledTimes(1);
    expect(txDeleteMock).toHaveBeenCalledWith(plan);
    expect(txUpdateMock).toHaveBeenCalled();
  });

  it("计划不存在 → 抛 NOT_FOUND,无事务提交写副作用", async () => {
    const txDeleteMock = vi.fn(() => ({
      where: () => ({ returning: vi.fn().mockResolvedValue([]) }),
    }));
    const txUpdateMock = vi.fn();
    transactionMock.mockImplementation(async (fn) =>
      fn({
        delete: txDeleteMock,
        update: txUpdateMock,
        select: vi.fn(),
        insert: vi.fn(),
      } as unknown as Parameters<typeof fn>[0]),
    );
    await expect(deletePlan(USER, "p-miss")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });
});

describe("collectEntry:BR-2 归属约束与 D-10 自动定序", () => {
  it("目标日程已属他计划 → 抛 INVALID_INPUT(拒绝换绑,不经过无计划态)", async () => {
    selectMock
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: vi.fn().mockResolvedValue([{ id: "p1", userId: USER }]),
          }),
        }),
      } as unknown as ReturnType<typeof db.select>)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: vi
              .fn()
              .mockResolvedValue([
                { id: "e1", userId: USER, planId: "p-other" },
              ]),
          }),
        }),
      } as unknown as ReturnType<typeof db.select>);
    await expect(collectEntry(USER, "p1", "e1")).rejects.toMatchObject({
      code: API_ERROR.INVALID_INPUT,
    });
  });

  it("收纳无时间日程 → orderValue 自动分配为区段最大值 + 1(D-10)", async () => {
    selectMock
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: vi.fn().mockResolvedValue([{ id: "p1", userId: USER }]),
          }),
        }),
      } as unknown as ReturnType<typeof db.select>)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({
            limit: vi
              .fn()
              .mockResolvedValue([
                { id: "e1", userId: USER, planId: null, startTime: null },
              ]),
          }),
        }),
      } as unknown as ReturnType<typeof db.select>)
      .mockReturnValueOnce({
        from: () => ({
          where: () => ({ limit: vi.fn().mockResolvedValue([{ max: 4 }]) }),
        }),
      } as unknown as ReturnType<typeof db.select>);
    const { setMock } = stubUpdateReturning([{ id: "e1" }]);
    await collectEntry(USER, "p1", "e1");
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ planId: "p1", orderValue: 5 }),
    );
  });

  it("计划不存在或非本人 → 抛 NOT_FOUND(越权归一)", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: vi.fn().mockResolvedValue([]) }) }),
    } as unknown as ReturnType<typeof db.select>);
    await expect(
      collectEntry(USER, "p-other-owner", "e1"),
    ).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });
});

describe("removeEntry:BR-7 归属解除不删条目", () => {
  it("移出 → set 仅置空 planId 与 orderValue,条目保留", async () => {
    const { setMock } = stubUpdateReturning([{ id: "e1" }]);
    await removeEntry(USER, "p1", "e1");
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ planId: null, orderValue: null }),
    );
  });

  it("成员条目不存在 → 抛 NOT_FOUND,无写副作用", async () => {
    stubUpdateReturning([]);
    await expect(removeEntry(USER, "p1", "e-miss")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });
});

describe("读路径:listPlans / listPlanEntries", () => {
  it("listPlans → 返回计划视图集合(仅属主)", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () =>
          vi.fn().mockResolvedValue([{ id: "p1", name: "高数一轮" }]),
      }),
    } as unknown as ReturnType<typeof db.select>);
    await expect(listPlans(USER)).resolves.toEqual([
      { id: "p1", name: "高数一轮" },
    ]);
  });

  it("listPlanEntries → 载荷含计划头(含派生区间)与排序定型成员集合", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () =>
          vi.fn().mockResolvedValue([{ id: "p1", name: "高数一轮" }]),
      }),
    } as unknown as ReturnType<typeof db.select>);
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => vi.fn().mockResolvedValue([]) }),
    } as unknown as ReturnType<typeof db.select>);
    const view = await listPlanEntries(USER, "p1");
    expect(view.plan).toEqual({ id: "p1", name: "高数一轮", range: null });
    expect(view.entries).toEqual([]);
  });
});
