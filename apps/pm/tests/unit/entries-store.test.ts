/**
 * 客户端状态层单测(S-09):store action 调请求层取数写自身。
 * mock 边界:store 之相邻依赖是 fetch(vi.stubGlobal 桩,单测纪律);
 * 模块单例 store 每例前重置为初始快照。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useContentStore } from "@/feature/content/presentation/store";

const ENTRY_VIEW = {
  id: "e1",
  dir: "docs/adr",
  name: "ADR-0055",
  type: "doc",
  status: "active",
  version: 1,
  fileCount: 1,
  updatedAt: "2026-12-24T00:00:00.000Z",
};

describe("内容列表状态切片", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ ok: true, data: [ENTRY_VIEW] }), {
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    useContentStore.setState({
      entries: [],
      loading: false,
      errorMessage: null,
    });
  });

  it("S-09 loadEntries 成功后写入 entries 并复位 loading", async () => {
    await useContentStore.getState().loadEntries();
    const state = useContentStore.getState();
    expect(state.loading).toBe(false);
    expect(state.errorMessage).toBeNull();
    expect(state.entries).toEqual([ENTRY_VIEW]);
  });

  it("S-09b loadEntries 失败:loading 复位且错误归一进 errorMessage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ ok: false, error: "LOAD_FAILED" }), {
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    await useContentStore.getState().loadEntries();
    const state = useContentStore.getState();
    expect(state.loading).toBe(false);
    expect(state.errorMessage).toBe("LOAD_FAILED");
    expect(state.entries).toEqual([]);
  });
});
