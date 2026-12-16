/**
 * 题库写路径服务单测(src/feature/bank/application/usecases/service):
 * 桩接相邻层 @/config/db,证整批值组装映射(题型/科目章节逐题对齐)、
 * insertedCount 回执与单题清除的未找到拒绝;事务与落库真值归接口轨
 * 真依赖直调(Stryker 只跑单测轨,事务回滚语义由接口轨断言)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { bankQuestion } from "@/db/schema";
import type { BankQuestionsCreateInput } from "@/feature/bank/validation";
import {
  createQuestions,
  deleteQuestion,
} from "@/feature/bank/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: { transaction: vi.fn(), delete: vi.fn() },
}));

const transactionMock = vi.mocked(db.transaction);
const deleteMock = vi.mocked(db.delete);

/** 造数:两题批次(题型不同,共章),字段全显式。 */
function batchInput(): BankQuestionsCreateInput {
  return {
    subject: "计算机网络",
    chapter: "第三章",
    questions: [
      {
        type: "choice",
        stem: "OSI 参考模型共分为几层?",
        options: ["四层", "七层"],
        answer: "七层",
        keyPoints: null,
      },
      {
        type: "short_answer",
        stem: "简述 TCP 三次握手的过程。",
        options: null,
        answer: "SYN → SYN+ACK → ACK",
        keyPoints: ["SYN", "ACK"],
      },
    ],
  };
}

/** 桩定事务内 insert 链:values/returning 暴露为可观测 mock,链尾恒已决。 */
function stubTransactionInsert(returnedIds: string[]): {
  insertMock: ReturnType<typeof vi.fn>;
  valuesMock: ReturnType<typeof vi.fn>;
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi
    .fn()
    .mockResolvedValue(returnedIds.map((id) => ({ id })));
  const valuesMock = vi.fn(() => ({ returning: returningMock }));
  const insertMock = vi.fn(() => ({ values: valuesMock }));
  transactionMock.mockImplementation((callback) =>
    callback({ insert: insertMock } as never),
  );
  return { insertMock, valuesMock, returningMock };
}

beforeEach(() => {
  transactionMock.mockReset();
  deleteMock.mockReset();
});

describe("createQuestions:整批原子入库编排", () => {
  it("整批映射落库:逐题对齐题型与题面,科目章节随批注入", async () => {
    const { insertMock, valuesMock } = stubTransactionInsert(["q-1", "q-2"]);
    const input = batchInput();

    const result = await createQuestions("user-1", input);

    expect(insertMock.mock.calls[0][0]).toBe(bankQuestion);
    expect(valuesMock).toHaveBeenCalledTimes(1);
    expect(valuesMock.mock.calls[0][0]).toEqual([
      {
        userId: "user-1",
        questionType: "choice",
        stem: "OSI 参考模型共分为几层?",
        options: ["四层", "七层"],
        answer: "七层",
        keyPoints: null,
        subject: "计算机网络",
        chapter: "第三章",
      },
      {
        userId: "user-1",
        questionType: "short_answer",
        stem: "简述 TCP 三次握手的过程。",
        options: null,
        answer: "SYN → SYN+ACK → ACK",
        keyPoints: ["SYN", "ACK"],
        subject: "计算机网络",
        chapter: "第三章",
      },
    ]);
    expect(result.insertedCount).toBe(2);
  });

  it("insertedCount 随 returning 行数回执(三行入库即回三)", async () => {
    const { returningMock } = stubTransactionInsert(["q-1", "q-2", "q-3"]);

    const result = await createQuestions("user-1", batchInput());

    expect(returningMock).toHaveBeenCalledTimes(1);
    expect(result.insertedCount).toBe(3);
  });
});

describe("deleteQuestion:单题清除编排", () => {
  /** 桩定 delete 链:returning 行由用例给定。 */
  function stubDelete(returnedIds: string[]): ReturnType<typeof vi.fn> {
    const whereMock = vi.fn(() => ({
      returning: vi.fn().mockResolvedValue(returnedIds.map((id) => ({ id }))),
    }));
    deleteMock.mockReturnValue({ where: whereMock } as never);
    return whereMock;
  }

  it("清除命中(id 与账号双匹配 returning 非空):正常返回", async () => {
    const whereMock = stubDelete(["q-1"]);

    await expect(deleteQuestion("user-1", "q-1")).resolves.toBeUndefined();
    expect(whereMock).toHaveBeenCalledTimes(1);
  });

  it("清除未找到(returning 空:不存在或非本人题):按 NOT_FOUND 契约拒绝", async () => {
    stubDelete([]);

    await expect(deleteQuestion("user-1", "q-ghost")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });
});
