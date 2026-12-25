// @vitest-environment jsdom
/**
 * 列表页组件测试(W4→ITEM-5 两栏重构):导出编排保留(S-12);
 * S-11 分组渲染断言已删除(开发者确认 2026-12-26)——分组形态
 * 退役为文件树,同语义由 content-tree-client.test.tsx S-1 承载。
 * mock 边界:组件之相邻依赖是 store(组件测试 mock store,单测纪律)
 * 与 fetch(导出编排)。
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const fetchStub = vi.hoisted(() => vi.fn());
const storeState = vi.hoisted(() => ({
  entries: [
    {
      id: "e1",
      dir: "docs/adr",
      name: "ADR-0055",
      type: "doc",
      status: "active",
      version: 1,
      fileCount: 1,
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
  ],
  loading: false,
  errorMessage: null,
  /** ITEM-5 新增 slice 字段桩(桩面补齐,断言语义不变) */
  filesByEntry: {},
  loadEntryDetail: vi.fn(async () => {}),
  loadEntries: vi.fn(async () => {}),
  clearError: vi.fn(),
}));

vi.stubGlobal("fetch", fetchStub);

vi.mock("@/feature/content/presentation/store", () => ({
  useContentStore: Object.assign(
    vi.fn((selector: (state: typeof storeState) => unknown) =>
      selector(storeState),
    ),
    { getState: () => storeState },
  ),
}));

import { ContentListPageClient } from "@/feature/content/presentation/components/ContentListPageClient";

describe("列表页", () => {
  afterEach(() => {
    cleanup();
    fetchStub.mockReset();
  });

  it("S-12 导出按钮:POST /api/exports 并呈现结果", async () => {
    fetchStub.mockResolvedValue(
      new Response(
        JSON.stringify({ ok: true, data: { exportedAt: "t", count: 1 } }),
        { headers: { "content-type": "application/json" } },
      ),
    );
    render(<ContentListPageClient />);
    fireEvent.click(screen.getByRole("button", { name: "导出" }));
    await waitFor(() => expect(fetchStub).toHaveBeenCalled());
    expect(fetchStub.mock.calls[0][0]).toBe("/api/exports");
    expect(await screen.findByText(/已导出 1 条/)).toBeTruthy();
  });
});
