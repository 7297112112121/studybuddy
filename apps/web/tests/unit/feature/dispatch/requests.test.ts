/**
 * 投送域统一接口客户端端点词汇测试(src/feature/dispatch/requests.ts):
 * fetch 全桩断言读/写端点的 URL、方法、content-type 头与载荷组装;契约
 * 结果解析语义归契约切面,此处证端点词汇单一来源。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchCreateDispatchRule,
  fetchDeleteDispatchRule,
  fetchDispatchRules,
  fetchSetDispatchRuleEnabled,
  fetchUpdateDispatchRule,
} from "@/feature/dispatch/requests";
import {
  API_ROUTES,
  apiAdminDispatchRule,
  apiAdminDispatchRuleEnabled,
} from "@/config/routes";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetchResponse(payload: unknown): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (): Promise<Response> => {
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("dispatch 端点词汇与请求组装", () => {
  it("读端点:清单按 agentId 查询串组装,响应经契约复验", async () => {
    const fetchMock = stubFetchResponse({
      ok: true,
      data: [
        {
          id: "r-1",
          agentId: "agt-1",
          scheduleSpec: { mode: "daily", time: "08:00" },
          actionType: "report",
          contentText: "内容",
          enabled: false,
          createdAt: "2026-12-11T00:00:00.000Z",
          updatedAt: "2026-12-11T00:00:00.000Z",
        },
      ],
    });

    const result = await fetchDispatchRules("agt/1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `${API_ROUTES.adminDispatchRules}?agentId=agt%2F1`,
    );
    expect(result.ok).toBe(true);
  });

  it("创建端点:POST 携 content-type 头与载荷", async () => {
    const fetchMock = stubFetchResponse({ ok: true, data: { id: "r-new" } });

    await fetchCreateDispatchRule({
      agentId: "agt-1",
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "report",
      contentText: "内容",
      enabled: true,
    });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(API_ROUTES.adminDispatchRules);
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "content-type": "application/json" });
    expect(JSON.parse(String(init.body))).toMatchObject({
      agentId: "agt-1",
      contentText: "内容",
    });
  });

  it("更新端点:PATCH 指向单条端点词汇并携载荷", async () => {
    const fetchMock = stubFetchResponse({ ok: true, data: {} });

    await fetchUpdateDispatchRule("r-1", { contentText: "改写" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(apiAdminDispatchRule("r-1"));
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ contentText: "改写" });
  });

  it("启停端点:PUT 指向启停端点词汇并携目标态", async () => {
    const fetchMock = stubFetchResponse({ ok: true });

    await fetchSetDispatchRuleEnabled("r-1", true);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(apiAdminDispatchRuleEnabled("r-1"));
    expect(init.method).toBe("PUT");
    expect(JSON.parse(String(init.body))).toEqual({ enabled: true });
  });

  it("删除端点:DELETE 指向单条端点词汇,无请求体", async () => {
    const fetchMock = stubFetchResponse({ ok: true });

    await fetchDeleteDispatchRule("r-1");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(apiAdminDispatchRule("r-1"));
    expect(init.method).toBe("DELETE");
    expect(init.body).toBeUndefined();
  });
});
