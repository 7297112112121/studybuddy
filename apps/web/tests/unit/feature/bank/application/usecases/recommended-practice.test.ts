/**
 * 推荐练习查询单测(src/feature/bank/application/usecases/queries):
 * 桩接相邻层 @/config/db,证有题返回最近新增题目所在科目/章节、空库返回
 * null(BR-07/BR-08);真实排序并列与账号隔离归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { loadRecommendedPractice } from "@/feature/bank/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

beforeEach(() => {
  selectMock.mockReset();
});

/** select→from→where→orderBy→limit 链尾给行集。 */
function stubSelectRows(rows: unknown[]): void {
  selectMock.mockReturnValue({
    from: () => ({
      where: () => ({
        orderBy: () => ({ limit: async () => rows }),
      }),
    }),
  } as never);
}

describe("loadRecommendedPractice 推荐练习查询", () => {
  it("题库有题:返回最近新增题目所在科目与章节", async () => {
    stubSelectRows([{ subject: "计算机网络", chapter: "第三章" }]);

    await expect(loadRecommendedPractice("u1")).resolves.toEqual({
      subject: "计算机网络",
      chapter: "第三章",
    });
  });

  it("题库为空:返回 null", async () => {
    stubSelectRows([]);

    await expect(loadRecommendedPractice("u1")).resolves.toBeNull();
  });
});
