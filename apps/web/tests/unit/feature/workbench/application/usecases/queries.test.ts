/**
 * 工作台读路径查询单测(src/feature/workbench/application/usecases/queries):
 * 桩接相邻层 @/config/db,证无记录默认三卡派生、保存列表透传与未知卡片
 * 类型读取忽略(BR-01/BR-02/BR-04);真实落库链路归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { loadWorkbenchLayout } from "@/feature/workbench/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

beforeEach(() => {
  selectMock.mockReset();
});

/** select→from→where→limit 链尾给行集。 */
function stubSelectRows(rows: unknown[]): void {
  selectMock.mockReturnValue({
    from: () => ({ where: () => ({ limit: async () => rows }) }),
  } as never);
}

describe("loadWorkbenchLayout 工作台摆放读取", () => {
  it("无摆放记录:返回默认三卡且顺序为今日安排→最近课堂→推荐练习", async () => {
    stubSelectRows([]);

    await expect(loadWorkbenchLayout("u1")).resolves.toEqual({
      cards: ["today_schedule", "recent_classroom", "recommended_practice"],
    });
  });

  it("有摆放记录:原样返回保存的有序卡片列表", async () => {
    stubSelectRows([{ cards: ["recommended_practice", "today_schedule"] }]);

    await expect(loadWorkbenchLayout("u1")).resolves.toEqual({
      cards: ["recommended_practice", "today_schedule"],
    });
  });

  it("存量列表含未知卡片类型:读取时忽略未知项", async () => {
    stubSelectRows([
      { cards: ["today_schedule", "legacy_card", "recent_classroom"] },
    ]);

    await expect(loadWorkbenchLayout("u1")).resolves.toEqual({
      cards: ["today_schedule", "recent_classroom"],
    });
  });
});
