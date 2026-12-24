/**
 * 编号管理切片单测:列表装载与占用列表选中装载。
 * mock 边界:store 的相邻依赖是 requests 层(mock,单测纪律)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const requestStubs = vi.hoisted(() => ({
  requestNumberingTypeList: vi.fn(),
  requestIssuedNumberList: vi.fn(),
}));

vi.mock("@/feature/numbering/requests", () => requestStubs);

import { useNumberingStore } from "@/feature/numbering/presentation/store";

const TYPE_VIEW = {
  id: "t1",
  typeKey: "USER",
  isBuiltin: true,
  baselineMax: 0,
  status: "active",
  issuedCount: 0,
  createdAt: "2026-12-24T00:00:00.000Z",
};

describe("编号管理切片", () => {
  beforeEach(() => {
    requestStubs.requestNumberingTypeList.mockReset();
    requestStubs.requestIssuedNumberList.mockReset();
  });

  it("N-16 loadTypes 装载类型列表", async () => {
    requestStubs.requestNumberingTypeList.mockResolvedValue([TYPE_VIEW]);
    await useNumberingStore.getState().loadTypes();
    expect(useNumberingStore.getState().types).toHaveLength(1);
    expect(useNumberingStore.getState().types[0]?.typeKey).toBe("USER");
  });

  it("N-16 selectType 记录选中并装载占用列表", async () => {
    requestStubs.requestIssuedNumberList.mockResolvedValue([
      {
        id: "i1",
        typeId: "t1",
        number: 6,
        issuedBy: "u1",
        issuedAt: "2026-12-24T00:00:00.000Z",
      },
    ]);
    await useNumberingStore.getState().selectType("t1");
    expect(useNumberingStore.getState().selectedTypeId).toBe("t1");
    expect(useNumberingStore.getState().issued).toHaveLength(1);
  });
});
