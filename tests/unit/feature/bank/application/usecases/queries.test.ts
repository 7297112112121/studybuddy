/**
 * 题库读路径查询单测(src/feature/bank/application/usecases/queries):
 * 桩接相邻层 @/config/db,证 select 投影形状(列锚定 schema 同名段)、
 * count(*) 聚合渲染、行到分组树的聚合分支与题目行透传映射;区间过滤
 * 与排序语义归接口轨真依赖直调(Stryker 只跑单测轨)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PgDialect } from "drizzle-orm/pg-core";

import { db } from "@/config/db";
import { bankQuestion } from "@/db/schema";
import type { BankQuestionView } from "@/feature/bank/validation";
import {
  listChapterQuestions,
  loadBankTree,
} from "@/feature/bank/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const dialect = new PgDialect();

/** 桩定查询链:from→where→(groupBy→orderBy|orderBy)→已决行,逐环暴露
 *  为可观测 mock;链尾恒返回给定行序。 */
function stubChain(rows: unknown): {
  fromMock: ReturnType<typeof vi.fn>;
  whereMock: ReturnType<typeof vi.fn>;
  groupByMock: ReturnType<typeof vi.fn>;
  orderByMock: ReturnType<typeof vi.fn>;
} {
  const orderByMock = vi.fn(() => Promise.resolve(rows));
  const groupByMock = vi.fn(() => ({ orderBy: orderByMock }));
  const whereMock = vi.fn(
    () => ({ groupBy: groupByMock, orderBy: orderByMock }) as never,
  );
  const fromMock = vi.fn(() => ({ where: whereMock }));
  selectMock.mockReturnValue({ from: fromMock } as never);
  return { fromMock, whereMock, groupByMock, orderByMock };
}

beforeEach(() => {
  selectMock.mockReset();
});

/** 分组行造数:行序即 SQL 侧已排定序(升序),聚合分支的被测输入。 */
function groupRow(subject: string, chapter: string, count: number) {
  return { subject, chapter, count };
}

describe("loadBankTree:分组索引聚合", () => {
  it("投影恰三列且列锚定 bankQuestion 同名段,count 为 count(*) 聚合", async () => {
    stubChain([]);

    await loadBankTree("user-1");

    const projection = selectMock.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(projection).sort()).toEqual([
      "chapter",
      "count",
      "subject",
    ]);
    expect(projection.subject).toBe(bankQuestion.subject);
    expect(projection.chapter).toBe(bankQuestion.chapter);
    expect(dialect.sqlToQuery(projection.count as never).sql).toBe("count(*)");
  });

  it("同科目多章节聚合进同一科目分组,章序保持行序;异科目另立分组", async () => {
    stubChain([
      groupRow("计算机网络", "第一章", 1),
      groupRow("计算机网络", "第三章", 2),
      groupRow("高等数学", "期末冲刺", 3),
    ]);

    const tree = await loadBankTree("user-1");

    expect(tree).toEqual([
      {
        subject: "计算机网络",
        chapters: [
          { chapter: "第一章", count: 1 },
          { chapter: "第三章", count: 2 },
        ],
      },
      {
        subject: "高等数学",
        chapters: [{ chapter: "期末冲刺", count: 3 }],
      },
    ]);
  });

  it("空库返回空分组索引", async () => {
    stubChain([]);

    await expect(loadBankTree("user-1")).resolves.toEqual([]);
  });
});

describe("listChapterQuestions:章节题目读取", () => {
  /** 题目行造数:字段全显式,期望断言逐字对照。 */
  function questionRow(id: string): BankQuestionView {
    return {
      id,
      questionType: "choice",
      stem: `题目${id}`,
      options: ["甲", "乙"],
      answer: "甲",
      keyPoints: null,
      subject: "计算机网络",
      chapter: "第三章",
    };
  }

  it("投影恰八列且各列锚定 bankQuestion 同名段", async () => {
    stubChain([]);

    await listChapterQuestions("user-1", "计算机网络", "第三章");

    const projection = selectMock.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(projection).sort()).toEqual([
      "answer",
      "chapter",
      "id",
      "keyPoints",
      "options",
      "questionType",
      "stem",
      "subject",
    ]);
    expect(projection.id).toBe(bankQuestion.id);
    expect(projection.questionType).toBe(bankQuestion.questionType);
    expect(projection.stem).toBe(bankQuestion.stem);
    expect(projection.options).toBe(bankQuestion.options);
    expect(projection.answer).toBe(bankQuestion.answer);
    expect(projection.keyPoints).toBe(bankQuestion.keyPoints);
    expect(projection.subject).toBe(bankQuestion.subject);
    expect(projection.chapter).toBe(bankQuestion.chapter);
  });

  it("查询行透传为视图行(题面字段逐行保形)", async () => {
    const rows = [questionRow("q-1"), questionRow("q-2")];
    stubChain(rows);

    await expect(
      listChapterQuestions("user-1", "计算机网络", "第三章"),
    ).resolves.toEqual(rows);
  });
});
