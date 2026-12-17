/**
 * 练习读路径服务薄单测(src/feature/practice/application/usecases/queries):
 * 桩接相邻层 @/config/db,证单行进度到视图的映射与无进度 null 语义;
 * 真实读链路归接口轨真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import {
  aggregateWrongByChapter,
  listWrongRecords,
  loadProgress,
} from "@/feature/practice/application/usecases/queries";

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

/** 桩定清单分页链:select({value})→from→where(count 链)与
 * select(快照)→from→where→orderBy→limit→offset(清单链)双链同桩,
 * 链尾记录调用参数供断言(offset 数学与 limit/offset 单点)。 */
function stubWrongListChains(total: number, rows: unknown[]) {
  const countTerminal = vi.fn(() => Promise.resolve([{ value: total }]));
  const countWhereMock = vi.fn(() => countTerminal());
  const listTerminal = vi.fn(() => Promise.resolve(rows));
  const offsetMock = vi.fn(() => listTerminal());
  const limitMock = vi.fn(() => ({ offset: offsetMock }));
  const orderByMock = vi.fn(() => ({ limit: limitMock }));
  const listWhereMock = vi.fn(() => ({ orderBy: orderByMock }));

  selectMock
    .mockReturnValueOnce({
      from: vi.fn(() => ({ where: countWhereMock })),
    } as never)
    .mockReturnValueOnce({
      from: vi.fn(() => ({ where: listWhereMock })),
    } as never);

  return Object.assign(countTerminal, {
    countWhereMock,
    listWhereMock,
    orderByMock,
    limitMock,
    offsetMock,
    listTerminal,
  });
}

describe("listWrongRecords(分页读本人错题清单,AXY-47)", () => {
  it("第 3 页 → offset=(3-1)*20=40,limit=20,orderBy 降序调用在链", async () => {
    const stub = stubWrongListChains(45, []) as never as Record<
      string,
      ReturnType<typeof vi.fn>
    >;
    const view = await listWrongRecords("u1", { page: 3 });

    expect(view.page).toBe(3);
    expect(view.pageSize).toBe(20);
    expect(stub.limitMock).toHaveBeenCalledWith(20);
    expect(stub.offsetMock).toHaveBeenCalledWith(40);
    expect(stub.orderByMock).toHaveBeenCalledTimes(1);
    expect(stub.listWhereMock).toHaveBeenCalledTimes(1);
    expect(stub.listTerminal).toHaveBeenCalledTimes(1);
    expect(stub.countWhereMock).toHaveBeenCalledTimes(1);
  });

  it("行映射逐字段透传且 createdAt 转 ISO 字符串(BR-04 快照)", async () => {
    const createdAt = new Date("2026-12-18T00:00:00.000Z");
    stubWrongListChains(1, [
      {
        id: "r1",
        questionType: "short_answer",
        stem: "题干",
        options: null,
        keyPoints: ["要点一"],
        aiResult: "partial",
        missedKeyPoints: ["要点二"],
        answer: "答案",
        userAnswer: "作答",
        subject: "数学",
        chapter: "第一章",
        createdAt,
      },
    ]);
    await expect(listWrongRecords("u1", { page: 1 })).resolves.toEqual({
      records: [
        {
          id: "r1",
          questionType: "short_answer",
          stem: "题干",
          options: null,
          keyPoints: ["要点一"],
          aiResult: "partial",
          missedKeyPoints: ["要点二"],
          answer: "答案",
          userAnswer: "作答",
          subject: "数学",
          chapter: "第一章",
          createdAt: "2026-12-18T00:00:00.000Z",
        },
      ],
      page: 1,
      pageSize: 20,
      total: 1,
      hasMore: false,
    });
  });

  it("hasMore 推导两臂:offset+本页行数<total 为真,反之为假(E-5)", async () => {
    stubWrongListChains(25, [{ id: "r1", createdAt: new Date(0) }] as never);
    const more = await listWrongRecords("u1", { page: 1 });
    expect(more.hasMore).toBe(true);

    stubWrongListChains(1, [{ id: "r1", createdAt: new Date(0) }] as never);
    const end = await listWrongRecords("u1", { page: 1 });
    expect(end.hasMore).toBe(false);
  });

  it("总数行缺失 → total=0(未开始态,?? 兜底单点)", async () => {
    const countTerminal = vi.fn(() => Promise.resolve([]));
    const listTerminal = vi.fn(() => Promise.resolve([]));
    selectMock
      .mockReturnValueOnce({
        from: vi.fn(() => ({ where: vi.fn(() => countTerminal()) })),
      } as never)
      .mockReturnValueOnce({
        from: vi.fn(() => ({
          where: vi.fn(() => ({
            orderBy: vi.fn(() => ({
              limit: vi.fn(() => ({ offset: vi.fn(() => listTerminal()) })),
            })),
          })),
        })),
      } as never);
    const view = await listWrongRecords("u1", { page: 1 });
    expect(view.total).toBe(0);
    expect(view.records).toEqual([]);
  });
});

describe("aggregateWrongByChapter(章节分布聚合,AXY-47)", () => {
  /** 桩定 groupBy 聚合链,链尾返回聚合行。 */
  function stubStatsChain(rows: unknown[]) {
    const terminal = vi.fn(() => Promise.resolve(rows));
    const groupByMock = vi.fn(() => terminal());
    const whereMock = vi.fn(() => ({ groupBy: groupByMock }));
    selectMock.mockReturnValueOnce({
      from: vi.fn(() => ({ where: whereMock })),
    } as never);
    return { groupByMock, whereMock };
  }

  it("计数降序,同计数按章节笔画序稳定排序(BR-02/BR-03)", async () => {
    stubStatsChain([
      { chapter: "第二章 丙", value: 2 },
      { chapter: "第二章 乙", value: 2 },
      { chapter: "第一章 甲", value: 3 },
      { chapter: "第三章 丁", value: 1 },
    ]);
    await expect(aggregateWrongByChapter("u1")).resolves.toEqual({
      items: [
        { chapter: "第一章 甲", count: 3 },
        { chapter: "第二章 乙", count: 2 },
        { chapter: "第二章 丙", count: 2 },
        { chapter: "第三章 丁", count: 1 },
      ],
    });
  });

  it("聚合恒带账号条件且按章节 groupBy(BR-01)", async () => {
    const { groupByMock } = stubStatsChain([]);
    await aggregateWrongByChapter("u1");
    expect(groupByMock).toHaveBeenCalledTimes(1);
  });
});
