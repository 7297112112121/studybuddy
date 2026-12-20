/**
 * 工作台写路径服务单测(src/feature/workbench/application/usecases/service):
 * 桩接相邻层 @/config/db,证按账号 upsert 完整有序卡片列表与空列表持久化
 * (BR-03/BR-04/INV-4);真实 upsert 落库与隔离归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbState = vi.hoisted(() => ({
  insertedValues: null as unknown,
  conflictConfig: null as unknown,
}));

vi.mock("@/config/db", () => ({
  db: {
    insert: vi.fn(() => ({
      values: (values: unknown) => ({
        onConflictDoUpdate: async (config: unknown) => {
          dbState.insertedValues = values;
          dbState.conflictConfig = config;
        },
      }),
    })),
  },
}));

import { saveWorkbenchLayout } from "@/feature/workbench/application/usecases/service";

beforeEach(() => {
  dbState.insertedValues = null;
  dbState.conflictConfig = null;
});

describe("saveWorkbenchLayout 工作台摆放保存", () => {
  it("保存有序列表:按账号写入完整卡片列表并整表覆盖", async () => {
    await saveWorkbenchLayout("u1", {
      cards: ["recent_classroom", "today_schedule"],
    });

    expect(dbState.insertedValues).toMatchObject({
      userId: "u1",
      cards: ["recent_classroom", "today_schedule"],
    });
    expect(dbState.conflictConfig).toMatchObject({
      set: { cards: ["recent_classroom", "today_schedule"] },
    });
  });

  it("保存空列表:持久化为空摆放而非回落默认", async () => {
    await saveWorkbenchLayout("u1", { cards: [] });

    expect(dbState.insertedValues).toMatchObject({
      userId: "u1",
      cards: [],
    });
    expect(dbState.conflictConfig).toMatchObject({
      set: { cards: [] },
    });
  });
});
