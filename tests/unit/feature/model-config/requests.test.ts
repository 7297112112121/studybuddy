/**
 * 模型配置域统一接口客户端端点词汇测试(src/feature/model-config/requests.ts):
 * fetch 全桩断言写端点请求组装(方法、URL、content-type 头)与读端点接线;
 * 契约结果解析语义归契约切面测试,此处只证端点词汇与请求头单一来源。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchAdminCreateModelConfig,
  fetchAdminCredentialTypes,
  fetchAdminUpdateModelConfig,
} from "@/feature/model-config/requests";
import { API_ROUTES, apiAdminModelConfig } from "@/config/routes";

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

describe("模型配置写端点请求组装", () => {
  it.each([
    [
      "创建模型配置",
      () =>
        fetchAdminCreateModelConfig({
          name: "n",
          providerType: "p",
          model: "m",
          apiKey: "k",
        }),
      "POST",
      API_ROUTES.adminModelConfigs,
    ] as const,
    [
      "更新模型配置",
      () => fetchAdminUpdateModelConfig("cfg-1", { name: "n" }),
      "PATCH",
      apiAdminModelConfig("cfg-1"),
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
      "创建模型配置",
      () =>
        fetchAdminCreateModelConfig({
          name: "n",
          providerType: "p",
          model: "m",
          apiKey: "k",
        }),
    ] as const,
    [
      "更新模型配置",
      () => fetchAdminUpdateModelConfig("cfg-1", { name: "n" }),
    ] as const,
  ])("%s:失败契约结果原样透传给调用侧", async (_label, invoke) => {
    stubContractFetch();

    const result = await invoke();

    expect(result).toEqual({ ok: false, error: "SAVE_FAILED" });
  });
});

describe("模型配置读端点接线", () => {
  it("凭据类型清单:GET 端点词汇且契约结果透传", async () => {
    const fetchMock = stubContractFetch();

    const result = await fetchAdminCredentialTypes();

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(API_ROUTES.adminCredentialTypes);
    expect(init.method ?? "GET").toBe("GET");
    expect(result).toEqual({ ok: false, error: "SAVE_FAILED" });
  });
});
