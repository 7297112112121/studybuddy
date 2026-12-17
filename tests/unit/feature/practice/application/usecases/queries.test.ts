/**
 * 练习读路径服务薄单测(src/feature/practice/application/usecases/queries):
 * 桩接相邻层 @/config/db,证单行进度到视图的映射与无进度 null 语义;
 * 真实读链路归接口轨真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { loadProgress } from "@/feature/practice/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

beforeEach(() => {
  selectMock.mockReset();
});

/** 桩定 select→from→where 链尾为已决 rows;where 返回 rows 的 Promise,对齐真实 drizzle thenable builder 的 await 语义。 */
function stubSelectChain(rows: unknown[]): void {
  const terminal = vi.fn(() => Promise.resolve(rows));
  const whereMock = vi.fn(() => terminal());
  const fromMock = vi.fn(() => ({ where: whereMock }));
  selectMock.mockReturnValue({ from: fromMock } as never);
}

describe("loadProgress(读练习进度)", () => {
  it("存在进行中进度行 → 映射为进度视图(状态/已答/跳过逐字段)", async () => {
    stubSelectChain([
      {
        status: "in_progress",
        answered: [
          { questionId: "q1", result: "correct" },
          { questionId: "q2", result: "wrong" },
        ],
        skipped: ["q3"],
      },
    ]);
    await expect(
      loadProgress("u1", { subject: "计算机网络", chapter: "第三章" }),
    ).resolves.toEqual({
      status: "in_progress",
      answered: [
        { questionId: "q1", result: "correct" },
        { questionId: "q2", result: "wrong" },
      ],
      skipped: ["q3"],
    });
  });

  it("无进度记录 → null(未开始态)", async () => {
    stubSelectChain([]);
    await expect(
      loadProgress("u1", { subject: "计算机网络", chapter: "第三章" }),
    ).resolves.toBeNull();
  });
});
