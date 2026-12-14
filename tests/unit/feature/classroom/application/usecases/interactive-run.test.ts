/**
 * 交互运行用例单测(归属单测轨):桩接相邻层 @/config/db 与桥接适配器后,
 * 证归属校验归一(NOT_FOUND/SAVE_FAILED)、桥接回执属主比对、终止记录落库
 * 字段映射与滚动淘汰边界;桥接内部行为归桥接单测,真链路归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { classroomRunRecord } from "@/db/schema";

import {
  startInteractiveRunSession,
  submitInteractiveRun,
  terminateInteractiveRun,
} from "@/feature/classroom/application/usecases/interactive-run";
import {
  startInteractiveRun,
  submitInteractiveInput,
  terminateInteractiveSession,
} from "@/feature/classroom/infrastructure/interactive-bridge";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock("@/feature/classroom/infrastructure/interactive-bridge", () => ({
  startInteractiveRun: vi.fn(),
  submitInteractiveInput: vi.fn(),
  terminateInteractiveSession: vi.fn(),
}));

const dbMock = vi.mocked(db);
const startMock = vi.mocked(startInteractiveRun);
const submitMock = vi.mocked(submitInteractiveInput);
const terminateMock = vi.mocked(terminateInteractiveSession);

const USER = "u-cls-1";

beforeEach(() => {
  [dbMock.select, dbMock.insert, dbMock.delete, dbMock.update].forEach((m) =>
    m.mockReset(),
  );
  [startMock, submitMock, terminateMock].forEach((m) => m.mockReset());
});

/** 桩定 select 链:from→where→(limit 归属校验 | orderBy 淘汰盘点)→值。 */
function stubSelectOnce(result: unknown[]): void {
  dbMock.select.mockReturnValueOnce({
    from: () => ({
      where: () => ({
        limit: () => Promise.resolve(result),
        orderBy: () => Promise.resolve(result),
      }),
    }),
  } as unknown as ReturnType<typeof db.select>);
}

describe("startInteractiveRunSession:归属校验与发起委托", () => {
  it("代码不存在或非本人 → 抛 NOT_FOUND,不发起桥接会话", async () => {
    stubSelectOnce([]);
    await expect(
      startInteractiveRunSession(USER, {
        codeId: "c-miss",
        language: "python",
        content: "print(1)",
      }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(startMock).not.toHaveBeenCalled();
  });

  it("桥接发起失败 → 折算 SAVE_FAILED 技术失败兜底码", async () => {
    stubSelectOnce([{ id: "c1" }]);
    startMock.mockResolvedValue({ ok: false });
    await expect(
      startInteractiveRunSession(USER, {
        codeId: "c1",
        language: "python",
        content: "print(1)",
      }),
    ).rejects.toMatchObject({ code: API_ERROR.SAVE_FAILED });
  });

  it("发起成功 → 委托桥接携快照与属主元数据,回会话标识", async () => {
    stubSelectOnce([{ id: "c1" }]);
    startMock.mockResolvedValue({ ok: true, sessionId: "s-1" });
    const view = await startInteractiveRunSession(USER, {
      codeId: "c1",
      language: "python",
      content: "name = input()",
    });
    expect(view).toEqual({ sessionId: "s-1" });
    expect(startMock).toHaveBeenCalledWith(
      { language: "python", content: "name = input()" },
      { meta: { ownerId: USER, codeId: "c1" } },
    );
  });
});

describe("submitInteractiveRun:所有权比对", () => {
  it("桥接提交失败 → 归一 NOT_FOUND", async () => {
    submitMock.mockResolvedValue({ ok: false, ownerId: USER });
    await expect(
      submitInteractiveRun(USER, { sessionId: "s-1", text: "x" }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });

  it("回执属主非本人 → 归一 NOT_FOUND(不送达他属主会话)", async () => {
    submitMock.mockResolvedValue({ ok: true, ownerId: "u-other" });
    await expect(
      submitInteractiveRun(USER, { sessionId: "s-1", text: "x" }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });

  it("属主匹配 → 送达成功无载荷", async () => {
    submitMock.mockResolvedValue({ ok: true, ownerId: USER });
    await expect(
      submitInteractiveRun(USER, { sessionId: "s-1", text: "x" }),
    ).resolves.toBeUndefined();
  });
});

describe("terminateInteractiveRun:终止落库与滚动淘汰", () => {
  function stubTerminateInsertReturning(rows: { id: string }[]): {
    valuesMock: ReturnType<typeof vi.fn>;
    returningMock: ReturnType<typeof vi.fn>;
  } {
    const returningMock = vi.fn().mockResolvedValue(rows);
    const valuesMock = vi.fn(() => ({ returning: returningMock }));
    dbMock.insert.mockReturnValue({
      values: valuesMock,
    } as unknown as ReturnType<typeof db.insert>);
    return { valuesMock, returningMock };
  }

  it("桥接终止失败或属主不符 → 归一 NOT_FOUND,不落库", async () => {
    terminateMock.mockResolvedValue({ ok: false, ownerId: USER });
    await expect(
      terminateInteractiveRun(USER, { sessionId: "s-1" }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });

    terminateMock.mockResolvedValue({
      ok: true,
      ownerId: "u-other",
      codeId: "c1",
      language: "python",
    });
    await expect(
      terminateInteractiveRun(USER, { sessionId: "s-1" }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(dbMock.insert).not.toHaveBeenCalled();
  });

  it("终止成功 → 已终止记录落库并回填记录标识", async () => {
    terminateMock.mockResolvedValue({
      ok: true,
      ownerId: USER,
      codeId: "c1",
      language: "python",
    });
    stubTerminateInsertReturning([{ id: "r-1" }]);
    stubSelectOnce([{ id: "a" }]); // 淘汰盘点:未超限
    const view = await terminateInteractiveRun(USER, { sessionId: "s-1" });
    expect(view).toEqual({ runId: "r-1", status: "terminated" });
    expect(dbMock.insert).toHaveBeenCalledWith(classroomRunRecord);
  });

  it("滚动淘汰:保留数未超上限不删除;超限按创建序删最旧", async () => {
    terminateMock.mockResolvedValue({
      ok: true,
      ownerId: USER,
      codeId: "c1",
      language: "python",
    });
    stubTerminateInsertReturning([{ id: "r-1" }]);

    // 未超限:10 条恰好
    const keep = Array.from({ length: 10 }, (_, i) => ({ id: `r${i}` }));
    stubSelectOnce(keep);
    await terminateInteractiveRun(USER, { sessionId: "s-1" });
    expect(dbMock.delete).not.toHaveBeenCalled();

    // 超限:11 条删最旧 1 条
    dbMock.delete.mockReset();
    const over = Array.from({ length: 11 }, (_, i) => ({ id: `r${i}` }));
    stubSelectOnce(over);
    dbMock.delete.mockReturnValue({
      where: () => Promise.resolve(),
    } as unknown as ReturnType<typeof db.delete>);
    await terminateInteractiveRun(USER, { sessionId: "s-1" });
    expect(dbMock.delete).toHaveBeenCalledTimes(1);
  });
});
