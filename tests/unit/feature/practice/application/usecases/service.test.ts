/**
 * 练习写路径服务薄单测(src/feature/practice/application/usecases/service):
 * 桩接相邻层 @/config/db(select 行集按调用次序出队、insert/update 写链、
 * transaction 以桩 tx 回调),证业务分支编排:空章 BR-09、单行开/续/重置
 * BR-08、复核判定 BR-02/03、重复/终结/越权拒绝 BR-04/08/11、单事务落定
 * 进度+错题快照 TR-01、跳题幂等 BR-10;事务落定与错题快照真值归接口轨
 * 真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import {
  PRACTICE_ALREADY_JUDGED,
  PRACTICE_CHAPTER_EMPTY,
  PRACTICE_ROUND_COMPLETED,
} from "@/feature/practice/error";
import {
  skipQuestion,
  startPractice,
  submitAnswer,
} from "@/feature/practice/application/usecases/service";
import { API_ERROR } from "@/config/error";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    transaction: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
  },
}));

const selectMock = vi.mocked(db.select);
const txMock = vi.mocked(db.transaction);
const dbInsertMock = vi.mocked(db.insert);
const dbUpdateMock = vi.mocked(db.update);

beforeEach(() => {
  selectMock.mockReset();
  txMock.mockReset();
  dbInsertMock.mockReset();
  dbUpdateMock.mockReset();
});

/** select 链按调用次序出队行集(链形 select→from→where 终值 rows)。 */
function stubSelectRows(...rowSets: unknown[][]): void {
  let call = 0;
  selectMock.mockImplementation(() => {
    const rows = rowSets[call] ?? [];
    call += 1;
    return {
      from: () => ({ where: () => Promise.resolve(rows) }),
    } as never;
  });
}

/** 写链形态桩:insert().values() 可直接 await,亦可
 *  .onConflictDoNothing().returning();update().set().where() 可直接
 *  await,亦可 .returning()。db 层与 tx 层各建一套,便于分别断言。 */
function buildWriteChain() {
  const returningMock = vi.fn<() => Promise<unknown[]>>(() =>
    Promise.resolve([]),
  );
  const conflictMock = vi.fn<() => { returning: typeof returningMock }>(() => ({
    returning: returningMock,
  }));
  const valuesMock = vi.fn<() => unknown>(() =>
    Object.assign(Promise.resolve(), {
      onConflictDoNothing: conflictMock,
      returning: returningMock,
    }),
  );
  const insertMock = vi.fn<() => unknown>(() => ({ values: valuesMock }));
  const whereMock = vi.fn<() => unknown>(() =>
    Object.assign(Promise.resolve([]), { returning: returningMock }),
  );
  const setMock = vi.fn<() => unknown>(() => ({ where: whereMock }));
  const updateMock = vi.fn<() => unknown>(() => ({ set: setMock }));
  return {
    insertMock,
    updateMock,
    valuesMock,
    setMock,
    whereMock,
    conflictMock,
    returningMock,
  };
}

/** db 层写链挂接;返回桩集供断言。 */
function stubDbWrite() {
  const chain = buildWriteChain();
  dbInsertMock.mockImplementation(chain.insertMock as never);
  dbUpdateMock.mockImplementation(chain.updateMock as never);
  return chain;
}

/** tx 层写链挂接(transaction 以桩 tx 执行回调)。 */
function stubTxWrite() {
  const chain = buildWriteChain();
  txMock.mockImplementation(async (callback) =>
    (callback as (tx: unknown) => Promise<unknown>)({
      insert: chain.insertMock,
      update: chain.updateMock,
    }),
  );
  return chain;
}

const SCOPE = { subject: "计算机网络", chapter: "第三章" };

function bankRow(overrides: Record<string, unknown> = {}) {
  return {
    id: "q1",
    userId: "u1",
    questionType: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "七层"],
    answer: "七层",
    keyPoints: null,
    subject: SCOPE.subject,
    chapter: SCOPE.chapter,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("startPractice(开始练习)", () => {
  it("章节无在库题 → 拒绝 PRACTICE_CHAPTER_EMPTY(BR-09)", async () => {
    stubSelectRows([]);
    await expect(startPractice("u1", SCOPE)).rejects.toMatchObject({
      code: PRACTICE_CHAPTER_EMPTY,
    });
  });

  it("无进度记录 → 建行落库(进行中空视图),insert 载荷为单行初值", async () => {
    stubSelectRows([{ id: "q1" }], []);
    const dbWrite = stubDbWrite();
    dbWrite.returningMock.mockResolvedValue([
      { status: "in_progress", answered: [], skipped: [] },
    ]);

    const view = await startPractice("u1", SCOPE);
    expect(view).toEqual({ status: "in_progress", answered: [], skipped: [] });
    expect(dbWrite.insertMock).toHaveBeenCalledTimes(1);
    expect(dbWrite.valuesMock).toHaveBeenCalledWith({
      userId: "u1",
      subject: SCOPE.subject,
      chapter: SCOPE.chapter,
      status: "in_progress",
      answered: [],
      skipped: [],
    });
    expect(dbWrite.conflictMock).toHaveBeenCalledTimes(1);
    expect(dbWrite.updateMock).not.toHaveBeenCalled();
  });

  it("进行中续作 → 原样返回既有进度视图,不写库", async () => {
    const progressRow = {
      id: "p1",
      status: "in_progress",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: ["q2"],
    };
    stubSelectRows([{ id: "q1" }], [progressRow]);
    const dbWrite = stubDbWrite();

    const view = await startPractice("u1", SCOPE);
    expect(view).toEqual({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: ["q2"],
    });
    expect(dbWrite.insertMock).not.toHaveBeenCalled();
    expect(dbWrite.updateMock).not.toHaveBeenCalled();
  });

  it("已完成轮 → 重置新一轮:update 载荷清空 answered/skipped(BR-08,A-3)", async () => {
    stubSelectRows(
      [{ id: "q1" }],
      [
        {
          id: "p1",
          status: "completed",
          answered: [{ questionId: "q1", result: "wrong" }],
          skipped: [],
        },
      ],
    );
    const dbWrite = stubDbWrite();
    dbWrite.returningMock.mockResolvedValue([
      { status: "in_progress", answered: [], skipped: [] },
    ]);

    const view = await startPractice("u1", SCOPE);
    expect(view).toEqual({ status: "in_progress", answered: [], skipped: [] });
    expect(dbWrite.insertMock).not.toHaveBeenCalled();
    expect(dbWrite.setMock).toHaveBeenCalledWith({
      status: "in_progress",
      answered: [],
      skipped: [],
      updatedAt: expect.any(Date),
    });
  });

  it("并发首开唯一冲突 → 回读并发方写入行(X-9)", async () => {
    const racedRow = { status: "in_progress", answered: [], skipped: [] };
    stubSelectRows([{ id: "q1" }], [], [racedRow]);
    const dbWrite = stubDbWrite();
    dbWrite.returningMock.mockResolvedValue([]);

    const view = await startPractice("u1", SCOPE);
    expect(view).toEqual(racedRow);
    expect(dbWrite.insertMock).toHaveBeenCalledTimes(1);
    expect(dbWrite.conflictMock).toHaveBeenCalledTimes(1);
  });
});

describe("submitAnswer(提交作答)", () => {
  const answerInput = { ...SCOPE, questionId: "q1", userAnswer: "七层" };

  it("题目不在库/已删/越权引用 → 拒绝 NOT_FOUND(BR-11)", async () => {
    stubSelectRows([]);
    await expect(submitAnswer("u1", answerInput)).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("进度已终结 → 拒绝 PRACTICE_ROUND_COMPLETED(BR-08)", async () => {
    stubSelectRows(
      [bankRow()],
      [{ id: "p1", status: "completed", answered: [], skipped: [] }],
    );
    await expect(submitAnswer("u1", answerInput)).rejects.toMatchObject({
      code: PRACTICE_ROUND_COMPLETED,
    });
  });

  it("同题重复提交 → 拒绝 PRACTICE_ALREADY_JUDGED(BR-04)", async () => {
    stubSelectRows(
      [bankRow()],
      [
        {
          id: "p1",
          status: "in_progress",
          answered: [{ questionId: "q1", result: "correct" }],
          skipped: [],
        },
      ],
    );
    await expect(submitAnswer("u1", answerInput)).rejects.toMatchObject({
      code: PRACTICE_ALREADY_JUDGED,
    });
  });

  it("答对:tx 更新进度(追加 answered/移除 skipped),错题零写入,回执 correct", async () => {
    stubSelectRows(
      [bankRow()],
      [
        {
          id: "p1",
          status: "in_progress",
          answered: [],
          skipped: ["q1"],
        },
      ],
      [{ id: "q1" }, { id: "q2" }],
    );
    const txWrite = stubTxWrite();

    const receipt = await submitAnswer("u1", answerInput);
    expect(receipt).toEqual({
      questionId: "q1",
      result: "correct",
      correctAnswer: "七层",
      status: "in_progress",
    });
    expect(txMock).toHaveBeenCalledTimes(1);
    expect(txWrite.setMock).toHaveBeenCalledWith({
      status: "in_progress",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: [],
      updatedAt: expect.any(Date),
    });
    expect(txWrite.valuesMock).not.toHaveBeenCalled();
  });

  it("答错:错题快照逐次写入 tx insert,末题判定完成转 completed(BR-06/07,EV-03)", async () => {
    stubSelectRows(
      [bankRow()],
      [{ id: "p1", status: "in_progress", answered: [], skipped: [] }],
      [{ id: "q1" }],
    );
    const txWrite = stubTxWrite();

    const receipt = await submitAnswer("u1", {
      ...SCOPE,
      questionId: "q1",
      userAnswer: "四层",
    });
    expect(receipt).toEqual({
      questionId: "q1",
      result: "wrong",
      correctAnswer: "七层",
      status: "completed",
    });
    expect(txWrite.setMock).toHaveBeenCalledWith({
      status: "completed",
      answered: [{ questionId: "q1", result: "wrong" }],
      skipped: [],
      updatedAt: expect.any(Date),
    });
    expect(txWrite.valuesMock).toHaveBeenCalledWith({
      userId: "u1",
      questionId: "q1",
      questionType: "choice",
      stem: "OSI 参考模型共分为几层?",
      options: ["四层", "七层"],
      answer: "七层",
      userAnswer: "四层",
      subject: SCOPE.subject,
      chapter: SCOPE.chapter,
    });
  });

  it("无进度行视为进行中:tx 建行落定(onConflict 兜底并发)", async () => {
    stubSelectRows([bankRow()], [], [{ id: "q1" }]);
    const txWrite = stubTxWrite();

    const receipt = await submitAnswer("u1", answerInput);
    expect(receipt.status).toBe("completed");
    expect(txWrite.updateMock).not.toHaveBeenCalled();
    expect(txWrite.valuesMock).toHaveBeenCalledWith({
      userId: "u1",
      subject: SCOPE.subject,
      chapter: SCOPE.chapter,
      status: "completed",
      answered: [{ questionId: "q1", result: "correct" }],
      skipped: [],
    });
    expect(txWrite.conflictMock).toHaveBeenCalledTimes(1);
  });

  it("对简答题提交 → 拒绝 INVALID_INPUT(BR-02,域内再拒)", async () => {
    stubSelectRows(
      [bankRow({ id: "q2", questionType: "short_answer", options: null })],
      [],
      [],
    );
    await expect(
      submitAnswer("u1", { ...SCOPE, questionId: "q2", userAnswer: "任意" }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });
});

describe("skipQuestion(跳题)", () => {
  const skipInput = { ...SCOPE, questionId: "q1" };

  it("题目不在库 → 拒绝 NOT_FOUND(BR-11)", async () => {
    stubSelectRows([]);
    await expect(skipQuestion("u1", skipInput)).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("进度已终结 → 拒绝 PRACTICE_ROUND_COMPLETED(BR-08)", async () => {
    stubSelectRows(
      [{ id: "q1" }],
      [{ id: "p1", status: "completed", answered: [], skipped: [] }],
    );
    await expect(skipQuestion("u1", skipInput)).rejects.toMatchObject({
      code: PRACTICE_ROUND_COMPLETED,
    });
  });

  it("追加跳过 → update 载荷 skipped 单条追加(BR-10)", async () => {
    stubSelectRows(
      [{ id: "q1" }],
      [{ id: "p1", status: "in_progress", answered: [], skipped: [] }],
    );
    const dbWrite = stubDbWrite();

    await skipQuestion("u1", skipInput);
    expect(dbWrite.insertMock).not.toHaveBeenCalled();
    expect(dbWrite.setMock).toHaveBeenCalledWith({
      skipped: ["q1"],
      updatedAt: expect.any(Date),
    });
  });

  it("重复跳题幂等 → skipped 不重复追加", async () => {
    stubSelectRows(
      [{ id: "q1" }],
      [{ id: "p1", status: "in_progress", answered: [], skipped: ["q1"] }],
    );
    const dbWrite = stubDbWrite();

    await skipQuestion("u1", skipInput);
    expect(dbWrite.setMock).toHaveBeenCalledWith({
      skipped: ["q1"],
      updatedAt: expect.any(Date),
    });
  });

  it("无进度行 → 建行落定(进行中,skipped 初始集)", async () => {
    stubSelectRows([{ id: "q1" }], []);
    const dbWrite = stubDbWrite();

    await skipQuestion("u1", skipInput);
    expect(dbWrite.updateMock).not.toHaveBeenCalled();
    expect(dbWrite.valuesMock).toHaveBeenCalledWith({
      userId: "u1",
      subject: SCOPE.subject,
      chapter: SCOPE.chapter,
      status: "in_progress",
      answered: [],
      skipped: ["q1"],
    });
    expect(dbWrite.conflictMock).toHaveBeenCalledTimes(1);
  });
});
