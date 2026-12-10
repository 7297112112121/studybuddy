/**
 * 工具域统一接口客户端端点词汇测试(src/feature/tool/requests.ts):fetch 全桩
 * 断言写端点请求组装(方法、URL、content-type 头);契约结果解析语义归
 * 契约切面测试,此处只证端点词汇与请求头单一来源。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchAdminCreateTool,
  fetchAdminSetToolState,
  fetchAdminUpdateAgentTools,
  fetchAdminUpdateTool,
} from "@/feature/tool/requests";
import {
  API_ROUTES,
  apiAdminAgentTools,
  apiAdminTool,
  apiAdminToolState,
} from "@/config/routes";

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

describe("工具写端点请求组装", () => {
  it.each([
    [
      "创建工具",
      () =>
        fetchAdminCreateTool({
          name: "n",
          description: "",
          isTeamDeveloped: false,
          connectionConfig: { transport: "stdio", command: "c" },
        }),
      "POST",
      API_ROUTES.adminTools,
    ] as const,
    [
      "更新工具",
      () => fetchAdminUpdateTool("tool-1", { name: "n" }),
      "PATCH",
      apiAdminTool("tool-1"),
    ] as const,
    [
      "工具启停",
      () =>
        fetchAdminSetToolState("tool-1", { enabled: true, confirmKick: false }),
      "POST",
      apiAdminToolState("tool-1"),
    ] as const,
    [
      "agent 工具集替换",
      () => fetchAdminUpdateAgentTools("agt-1", { toolIds: [] }),
      "PUT",
      apiAdminAgentTools("agt-1"),
    ] as const,
  ])(
    "%s:POST/PATCH/PUT 携带 JSON content-type 头并指向端点词汇 URL",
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
      "创建工具",
      () =>
        fetchAdminCreateTool({
          name: "n",
          description: "",
          isTeamDeveloped: false,
          connectionConfig: { transport: "stdio", command: "c" },
        }),
    ] as const,
    ["更新工具", () => fetchAdminUpdateTool("tool-1", { name: "n" })] as const,
    [
      "工具启停",
      () =>
        fetchAdminSetToolState("tool-1", { enabled: true, confirmKick: false }),
    ] as const,
    [
      "agent 工具集替换",
      () => fetchAdminUpdateAgentTools("agt-1", { toolIds: [] }),
    ] as const,
  ])("%s:失败契约结果原样透传给调用侧", async (_label, invoke) => {
    stubContractFetch();

    const result = await invoke();

    expect(result).toEqual({ ok: false, error: "SAVE_FAILED" });
  });
});
