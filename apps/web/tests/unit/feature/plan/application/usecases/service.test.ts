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

/** 桩定 insert 链:values/returning 暴露为可观测 mock,returning 恒返回给定行序。 */
function stubInsertReturning(rows: unknown[]): {
  valuesMock: ReturnType<typeof vi.fn>;
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const valuesMock = vi.fn(() => ({ returning: returningMock }));
  insertMock.mockReturnValue({ values: valuesMock } as unknown as ReturnType<
    typeof db.insert
  >);
  return { valuesMock, returningMock };
}

/** 桩定 update 链:set/where/returning 暴露为可观测 mock。 */
function stubUpdateReturning(rows: { id: string }[]): {
  setMock: ReturnType<typeof vi.fn>;
  whereMock: ReturnType<typeof vi.fn>;
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const whereMock = vi.fn(() => ({ returning: returningMock }));
  const setMock = vi.fn(() => ({ where: whereMock }));
  updateMock.mockReturnValue({ set: setMock } as unknown as ReturnType<
    typeof db.update
  >);
  return { setMock, whereMock, returningMock };
}

/** 桩定 select 链:每次调用按序弹出一跳 from→where→(limit?)→值。 */
function stubSelectSequence(...results: unknown[]): void {
  for (const result of results) {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: vi.fn().mockResolvedValue(result),
        }),
      }),
    } as unknown as ReturnType<typeof db.select>);
  }
}

describe("createPlan:BR-1 名称落库映射", () => {
  it("合法名称 → insert 收到 userId 与 name 映射,读回计划视图", async () => {
    const { valuesMock, returningMock } = stubInsertReturning([
      { id: "p1", name: "高数一轮", userId: USER },
    ]);
    const view = await createPlan(USER, { name: "高数一轮" });
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({ userId: USER, name: "高数一轮" }),
    );
    expect(returningMock).toHaveBeenCalledWith({
      id: plan.id,
      name: plan.name,
    });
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

  it("update 命中 → set 收到新名称与更新时间戳,投影读回 id", async () => {
    const { setMock, returningMock } = stubUpdateReturning([{ id: "p1" }]);
    await renamePlan(USER, "p1", { name: "改名" });
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: "改名" }),
    );
    expect(returningMock).toHaveBeenCalledWith({ id: plan.id });
  });
});

describe("deletePlan:BR-7 删计划不清日程", () => {
  it("事务内两步:删计划行 + 成员归属置空,零条目删除", async () => {
    const txDeleteReturningMock = vi.fn().mockResolvedValue([{ id: "p1" }]);
    const txDeleteMock = vi.fn(() => ({
      where: () => ({ returning: txDeleteReturningMock }),
    }));
    const txUpdateSetMock = vi.fn(() => ({
      where: () => ({
        returning: vi.fn().mockResolvedValue([]),
      }),
    }));
    const txUpdateMock = vi.fn(() => ({ set: txUpdateSetMock }));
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
    expect(txDeleteReturningMock).toHaveBeenCalledWith({ id: plan.id });
    expect(txUpdateSetMock).toHaveBeenCalledWith({
      planId: null,
      orderValue: null,
    });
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
    expect(txUpdateMock).not.toHaveBeenCalled();
  });
});

describe("collectEntry:BR-2 归属约束与 D-10 自动定序", () => {
  it("目标日程已属他计划 → 抛 INVALID_INPUT(拒绝换绑,不经过无计划态)", async () => {
    stubSelectSequence(
      [{ id: "p1", userId: USER }],
      [{ id: "e1", userId: USER, planId: "p-other" }],
    );
    await expect(collectEntry(USER, "p1", "e1")).rejects.toMatchObject({
      code: API_ERROR.INVALID_INPUT,
    });
  });

  it("收纳无时间日程 → orderValue 自动分配为区段最大值 + 1(D-10)", async () => {
    stubSelectSequence(
      [{ id: "p1", userId: USER }],
      [{ id: "e1", userId: USER, planId: null, startTime: null }],
      [{ max: 4 }],
    );
    const { setMock } = stubUpdateReturning([{ id: "e1" }]);
    await collectEntry(USER, "p1", "e1");
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ planId: "p1", orderValue: 5 }),
    );
  });

  it("区段无既有无时间日程 → orderValue 落 1(max 空序兜底)", async () => {
    stubSelectSequence(
      [{ id: "p1", userId: USER }],
      [{ id: "e1", userId: USER, planId: null, startTime: null }],
      [],
    );
    const { setMock } = stubUpdateReturning([{ id: "e1" }]);
    await collectEntry(USER, "p1", "e1");
    expect(setMock).toHaveBeenCalledWith(
      expect.objectContaining({ planId: "p1", orderValue: 1 }),
    );
  });

  it("收纳有时间日程 → orderValue 保持 null,不查区段最大值", async () => {
    stubSelectSequence(
      [{ id: "p1", userId: USER }],
      [{ id: "e1", userId: USER, planId: null, startTime: "09:00:00" }],
    );
    const { setMock } = stubUpdateReturning([{ id: "e1" }]);
    await collectEntry(USER, "p1", "e1");
    expect(setMock).toHaveBeenCalledWith({
      planId: "p1",
      orderValue: null,
    });
    expect(selectMock).toHaveBeenCalledTimes(2);
  });

  it("计划不存在或非本人 → 抛 NOT_FOUND(越权归一)", async () => {
    stubSelectSequence([]);
    await expect(
      collectEntry(USER, "p-other-owner", "e1"),
    ).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("目标日程不存在或非本人 → 抛 NOT_FOUND", async () => {
    stubSelectSequence([{ id: "p1", userId: USER }], []);
    await expect(collectEntry(USER, "p1", "e-miss")).rejects.toMatchObject({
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
  it("listPlans → 返回计划视图集合(仅属主),投影仅 id/name", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => Promise.resolve([{ id: "p1", name: "高数一轮" }]),
      }),
    } as unknown as ReturnType<typeof db.select>);
    await expect(listPlans(USER)).resolves.toEqual([
      { id: "p1", name: "高数一轮" },
    ]);
    expect(selectMock).toHaveBeenCalledWith({
      id: plan.id,
      name: plan.name,
    });
  });

  it("listPlanEntries → 载荷含计划头(含派生区间)与排序定型成员集合", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => Promise.resolve([{ id: "p1", name: "高数一轮" }]),
      }),
    } as unknown as ReturnType<typeof db.select>);
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => Promise.resolve([]) }),
    } as unknown as ReturnType<typeof db.select>);
    const view = await listPlanEntries(USER, "p1");
    expect(view.plan).toEqual({ id: "p1", name: "高数一轮", range: null });
    expect(view.entries).toEqual([]);
  });

  it("计划不存在或非本人 → 抛 NOT_FOUND", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => Promise.resolve([]) }),
    } as unknown as ReturnType<typeof db.select>);
    await expect(listPlanEntries(USER, "p-miss")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("成员条目映射:DB timestamp 转 wire 完整日期时间,跨日条目区间终点计至结束日期", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => Promise.resolve([{ id: "p1", name: "高数一轮" }]),
      }),
    } as unknown as ReturnType<typeof db.select>);
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () =>
          Promise.resolve([
            {
              id: "e1",
              date: "2026-12-20",
              title: " 跨日条目",
              content: null,
              startTime: "2026-12-20 09:30:00",
              endTime: "2026-12-22 18:45:00",
              orderValue: null,
            },
            {
              id: "e2",
              date: "2026-12-14",
              title: "无时间条目",
              content: "备注",
              startTime: null,
              endTime: null,
              orderValue: 1,
            },
          ]),
      }),
    } as unknown as ReturnType<typeof db.select>);
    const view = await listPlanEntries(USER, "p1");
    expect(view.plan.range).toEqual({ start: "2026-12-14", end: "2026-12-22" });
    expect(view.entries.map((e) => e.id)).toEqual(["e1", "e2"]);
    expect(view.entries[0]).toMatchObject({
      startTime: "2026-12-20T09:30",
      endTime: "2026-12-22T18:45",
    });
  });
});
