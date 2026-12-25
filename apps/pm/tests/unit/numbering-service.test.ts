/**
 * 编号域写用例单测(S-N 系列):BR-03 唯一(含软删)/BR-06 只增不减/
 * BR-04 顺延(基线与已发号两源)/NOT_FOUND 语义(不存在与已软删)。
 * mock 边界:被测层 service 的相邻依赖是 db 模块(单测纪律);
 * db 以桩链供数,事务中间步(FOR UPDATE 链)有对应桩(桩面按 D-02 链路)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbStub = vi.hoisted(() => ({
  transaction: vi.fn(),
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: dbStub,
}));

import {
  createNumberingType,
  deleteNumberingType,
  issueNumber,
  issueNumberByKey,
  updateNumberingBaseline,
} from "@/feature/numbering";

const TYPE_ROW = {
  id: "t1",
  typeKey: "ITEM",
  isBuiltin: true,
  baselineMax: 10,
  status: "active",
  createdBy: "u1",
  createdAt: new Date("2026-12-24T00:00:00Z"),
  updatedAt: new Date("2026-12-24T00:00:00Z"),
};

/** 桩链:from/where/for 可链式,末尾 await 解析为给定行集 */
function stubChain(rows: unknown[]): unknown {
  const chain: Record<string, unknown> = {
    from: () => chain,
    where: () => chain,
    for: () => chain,
    set: () => chain,
    values: async () => ({}),
    then: (res: (r: unknown) => unknown) => Promise.resolve(rows).then(res),
  };
  return chain;
}

describe("编号域写用例", () => {
  beforeEach(() => {
    dbStub.transaction.mockReset();
    dbStub.select.mockReset();
    dbStub.insert.mockReset();
    dbStub.update.mockReset();
  });

  it("N-03 前缀重名(软删类型占位)抛 TYPE_KEY_TAKEN(BR-03/D-07)", async () => {
    dbStub.select.mockReturnValue(stubChain([{ id: "t9", status: "deleted" }]));
    await expect(
      createNumberingType("u1", { typeKey: "USER" }),
    ).rejects.toMatchObject({ code: "TYPE_KEY_TAKEN" });
  });

  it("N-06 基线回缩抛 BASELINE_SHRINK(BR-06 只增不减)", async () => {
    dbStub.select.mockReturnValue(stubChain([TYPE_ROW]));
    dbStub.update.mockReturnValue(stubChain([]));
    await expect(
      updateNumberingBaseline("u1", "t1", { baselineMax: 4 }),
    ).rejects.toMatchObject({ code: "BASELINE_SHRINK" });
  });

  it("N-07 基线大于已发号时取号=基线+1(AC-6)", async () => {
    const txSelect = vi.fn();
    txSelect
      .mockReturnValueOnce(stubChain([TYPE_ROW]))
      .mockReturnValueOnce(stubChain([]));
    const txInsert = vi.fn(() => ({ values: async () => ({}) }));
    dbStub.transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) =>
        cb({ select: txSelect, insert: txInsert }),
    );
    const result = await issueNumber("u1", "t1");
    expect(result.number).toBe(11);
  });

  it("N-08 已发号大于基线时取号=已发最大+1 且旧号不发(AC-2)", async () => {
    const txSelect = vi.fn();
    txSelect
      .mockReturnValueOnce(stubChain([{ ...TYPE_ROW, baselineMax: 0 }]))
      .mockReturnValueOnce(stubChain([{ number: 5 }, { number: 2 }]));
    const txInsert = vi.fn(() => ({ values: async () => ({}) }));
    dbStub.transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) =>
        cb({ select: txSelect, insert: txInsert }),
    );
    const result = await issueNumber("u1", "t1");
    expect(result.number).toBe(6);
  });

  it("N-04 类型不存在取号抛 NOT_FOUND", async () => {
    const txSelect = vi.fn().mockReturnValue(stubChain([]));
    dbStub.transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) =>
        cb({ select: txSelect, insert: vi.fn() }),
    );
    await expect(issueNumber("u1", "missing")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("N-05 已软删类型取号与再删均抛 NOT_FOUND(BR-05)", async () => {
    const txSelect = vi
      .fn()
      .mockReturnValue(stubChain([{ ...TYPE_ROW, status: "deleted" }]));
    dbStub.transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) =>
        cb({ select: txSelect, insert: vi.fn() }),
    );
    await expect(issueNumber("u1", "t1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    dbStub.select.mockReturnValue(
      stubChain([{ ...TYPE_ROW, status: "deleted" }]),
    );
    await expect(deleteNumberingType("u1", "t1")).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("N-09 按 typeKey 定位 active 类型取号成功(CLI 通道)", async () => {
    dbStub.select.mockReturnValueOnce(stubChain([{ id: "t1" }]));
    const txSelect = vi.fn();
    txSelect
      .mockReturnValueOnce(stubChain([TYPE_ROW]))
      .mockReturnValueOnce(stubChain([]));
    const txInsert = vi.fn(() => ({ values: async () => ({}) }));
    dbStub.transaction.mockImplementation(
      async (cb: (tx: unknown) => unknown) =>
        cb({ select: txSelect, insert: txInsert }),
    );
    const result = await issueNumberByKey("u1", { typeKey: "ITEM" });
    expect(result.number).toBe(11);
    expect(result.typeId).toBe("t1");
  });

  it("N-10 typeKey 无 active 类型抛 NOT_FOUND(不存在或已软删)", async () => {
    dbStub.select.mockReturnValue(stubChain([]));
    await expect(
      issueNumberByKey("u1", { typeKey: "CHORE" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
