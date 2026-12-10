/**
 * admin 域统一接口客户端端点词汇测试(src/feature/admin/requests.ts):fetch 全桩
 * 断言写端点请求组装(方法、URL、content-type 头)与读端点接线;契约结果
 * 解析语义归契约切面测试,此处只证端点词汇与请求头单一来源。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchAdminCreateAgent,
  fetchAdminUpdateAgent,
} from "@/feature/admin/requests";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";

function stubContractFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (): Promise<Response> => {
    return new Response(JSON.stringify({ ok: false, error: "SAVE_FAILED" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("admin 写端点请求组装", () => {
  it.each([
    [
      "创建 agent",
      () =>
        fetchAdminCreateAgent({
          name: "n",
          systemPrompt: "p",
          chatConfig: {} as never,
          modelConfigId: "cfg-1",
        }),
      "POST",
      API_ROUTES.adminAgents,
    ] as const,
    [
      "更新 agent",
      () => fetchAdminUpdateAgent("agt-1", { modelConfigId: "cfg-1" }),
      "PATCH",
      apiAdminAgent("agt-1"),
    ] as const,
  ])(
    "%s:POST/PATCH 携带 JSON content-type 头并指向端点词汇 URL",
    async (_label, invoke, method, url) => {
      const fetchMock = stubContractFetch();

      await invoke();

      const [fetchedUrl, init] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(fetchedUrl).toBe(url);
      expect(init.method).toBe(method);
      expect(init.headers).toMatchObject({
        "content-type": "application/json",
      });
    },
  );

  it.each([
    [
      "创建 agent",
      () =>
        fetchAdminCreateAgent({
          name: "n",
          systemPrompt: "p",
          chatConfig: {} as never,
          modelConfigId: "cfg-1",
        }),
    ] as const,
    [
      "更新 agent",
      () => fetchAdminUpdateAgent("agt-1", { modelConfigId: "cfg-1" }),
    ] as const,
  ])("%s:失败契约结果原样透传给调用侧", async (_label, invoke) => {
    stubContractFetch();

    const result = await invoke();

    expect(result).toEqual({ ok: false, error: "SAVE_FAILED" });
  });
});
