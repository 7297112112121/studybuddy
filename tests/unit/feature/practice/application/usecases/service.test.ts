/**
 * 练习写路径服务薄单测(src/feature/practice/application/usecases/service):
 * 桩接相邻层 @/config/db,证业务状态约束的契约化拒绝(空章 BR-09、
 * 已完成轮 BR-08);事务落定与错题快照真值归接口轨真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import {
  PRACTICE_CHAPTER_EMPTY,
  PRACTICE_ROUND_COMPLETED,
} from "@/feature/practice/error";
import {
  skipQuestion,
  startPractice,
  submitAnswer,
} from "@/feature/practice/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn(), transaction: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

beforeEach(() => {
  selectMock.mockReset();
});

/** 桩定 select→from→where 链尾为已决 rows;where 返回 rows 的 Promise,
 *  对齐真实 drizzle thenable builder 的 await 语义(链中段仅作可达桩)。 */
function stubSelectChain(rows: unknown[]): void {
  const terminal = vi.fn(() => Promise.resolve(rows));
  const whereMock = vi.fn(() => terminal());
  const fromMock = vi.fn(() => ({ where: whereMock }));
  selectMock.mockReturnValue({ from: fromMock } as never);
}

describe("startPractice(开始练习)", () => {
  it("章节无在库题 → 拒绝 PRACTICE_CHAPTER_EMPTY(BR-09)", async () => {
    stubSelectChain([]);
    await expect(
      startPractice("u1", { subject: "计算机网络", chapter: "第九章" }),
    ).rejects.toMatchObject({ code: PRACTICE_CHAPTER_EMPTY });
  });
});

describe("submitAnswer(提交作答)", () => {
  it("进度已终结(completed)→ 拒绝 PRACTICE_ROUND_COMPLETED(BR-08)", async () => {
    stubSelectChain([{ status: "completed", answered: [], skipped: [] }]);
    await expect(
      submitAnswer("u1", {
        subject: "计算机网络",
        chapter: "第三章",
        questionId: "q1",
        userAnswer: "七层",
      }),
    ).rejects.toMatchObject({ code: PRACTICE_ROUND_COMPLETED });
  });
});

describe("skipQuestion(跳题)", () => {
  it("进度已终结(completed)→ 拒绝 PRACTICE_ROUND_COMPLETED(BR-08)", async () => {
    stubSelectChain([{ status: "completed", answered: [], skipped: [] }]);
    await expect(
      skipQuestion("u1", {
        subject: "计算机网络",
        chapter: "第三章",
        questionId: "q1",
      }),
    ).rejects.toMatchObject({ code: PRACTICE_ROUND_COMPLETED });
  });
});
