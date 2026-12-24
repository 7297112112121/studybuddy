/**
 * 客户端请求层单测(S-08):信封复验与取数。
 * mock 边界:requests 层的相邻依赖是 fetch(vi.stubGlobal 桩,单测纪律)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { requestEntryList } from "@/feature/content/requests";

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

function stubFetch(body: unknown): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify(body), {
          headers: { "content-type": "application/json" },
        }),
    ),
  );
}

describe("客户端请求层", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("S-08 列表请求返回信封 data 半边的视图数组", async () => {
    stubFetch({ ok: true, data: [ENTRY_VIEW] });
    const list = await requestEntryList();
    expect(list).toEqual([ENTRY_VIEW]);
  });

  it("S-08b 失败臂折算:信封 ok:false 归一为请求层错误(错误码承载)", async () => {
    stubFetch({ ok: false, error: "LOAD_FAILED" });
    await expect(requestEntryList()).rejects.toThrow("LOAD_FAILED");
  });
});
