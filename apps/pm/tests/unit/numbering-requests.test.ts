/**
 * 编号域客户端请求层单测:信封复验与 URL/方法组装。
 * mock 边界:requests 层的相邻依赖是 fetch(vi.stubGlobal 桩,单测纪律)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  requestIssueNumber,
  requestNumberingTypeList,
} from "@/feature/numbering/requests";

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

describe("编号域客户端请求层", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("N-15 类型列表请求返回信封 data 半边视图数组", async () => {
    stubFetch({
      ok: true,
      data: [
        {
          id: "t1",
          typeKey: "USER",
          isBuiltin: true,
          baselineMax: 0,
          status: "active",
          issuedCount: 0,
          createdAt: "2026-12-24T00:00:00.000Z",
        },
      ],
    });
    const list = await requestNumberingTypeList();
    expect(list).toHaveLength(1);
    expect(fetch).toHaveBeenCalledWith("/api/numbering/types", {
      method: "GET",
    });
  });

  it("N-15 取号请求命中 issue 端点并返回新编号", async () => {
    stubFetch({
      ok: true,
      data: {
        id: "i1",
        typeId: "t1",
        number: 6,
        issuedAt: "2026-12-24T00:00:00.000Z",
      },
    });
    const result = await requestIssueNumber("t1");
    expect(result.number).toBe(6);
    expect(fetch).toHaveBeenCalledWith("/api/numbering/types/t1/issue", {
      method: "POST",
    });
  });

  it("N-15 失败臂折算为请求层错误(错误码承载)", async () => {
    stubFetch({ ok: false, error: "TYPE_KEY_TAKEN" });
    await expect(requestNumberingTypeList()).rejects.toThrow("TYPE_KEY_TAKEN");
  });
});
