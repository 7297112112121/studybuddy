/**
 * 详情惰性加载状态层单测(ITEM-5 S-2/S-8,D-02):loadEntryDetail
 * 缓存命中免二次拉取、失败写入 errorMessage。
 * mock 边界:store 之相邻依赖是 fetch(vi.stubGlobal 桩,单测纪律)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useContentStore } from "@/feature/content/presentation/store";

const DETAIL = {
  entry: {
    id: "e1",
    dir: "docs/adr",
    name: "ADR-0055",
    type: "doc",
    status: "active",
    version: 1,
    fileCount: 1,
    updatedAt: "2026-12-24T00:00:00.000Z",
  },
  files: [
    {
      id: "f1",
      path: "content.md",
      content: "正文甲",
      updatedAt: "2026-12-24T00:00:00.000Z",
    },
  ],
};

function detailResponse(): Response {
  return new Response(JSON.stringify({ ok: true, data: DETAIL }), {
    headers: { "content-type": "application/json" },
  });
}

describe("详情惰性加载切片", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => detailResponse()),
    );
    useContentStore.setState({
      filesByEntry: {},
      errorMessage: null,
    });
  });

  it("S-2 首次 loadEntryDetail 拉取 detail 并写入 filesByEntry 缓存", async () => {
    await useContentStore.getState().loadEntryDetail("e1");
    expect(vi.mocked(fetch).mock.calls.length).toBe(1);
    expect(vi.mocked(fetch).mock.calls[0][0]).toBe("/api/entries/e1");
    expect(useContentStore.getState().filesByEntry["e1"]).toEqual(DETAIL.files);
  });

  it("S-2b 二次 loadEntryDetail 缓存命中,不再发起 fetch", async () => {
    await useContentStore.getState().loadEntryDetail("e1");
    await useContentStore.getState().loadEntryDetail("e1");
    expect(vi.mocked(fetch).mock.calls.length).toBe(1);
  });

  it("S-8 loadEntryDetail 失败:错误归一进 errorMessage,缓存不写入", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          new Response(JSON.stringify({ ok: false, error: "LOAD_FAILED" }), {
            headers: { "content-type": "application/json" },
          }),
      ),
    );
    await useContentStore.getState().loadEntryDetail("e1");
    const state = useContentStore.getState();
    expect(state.errorMessage).toBe("LOAD_FAILED");
    expect(state.filesByEntry["e1"]).toBeUndefined();
  });
});
