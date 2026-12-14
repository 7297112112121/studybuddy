/**
 * plan 域统一接口客户端端点词汇测试(src/feature/plan/requests.ts):
 * fetch 全桩断言读端点接线与写端点请求组装(方法、URL、JSON 体、content-type 头);
 * 契约结果解析语义归契约切面测试,此处只证端点词汇与请求组装单一来源。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  collectPlanEntry,
  createPlanRequest,
  deletePlanRequest,
  fetchPlanEntries,
  fetchPlans,
  fetchUnplannedEntries,
  removePlanEntryRequest,
  renamePlanRequest,
} from "@/feature/plan/requests";
import {
  API_ROUTES,
  apiPlan,
  apiPlanEntries,
  apiPlanEntry,
} from "@/config/routes";

function stubContractFetch(): ReturnType<typeof vi.fn> {
  const fetchMock = vi.fn(async (): Promise<Response> => {
    return new Response(
      JSON.stringify({ ok: false, error: "INTERNAL_ERROR" }),
      {
        status: 500,
        headers: { "content-type": "application/json" },
      },
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** 取首个 fetch 调用的 [url, init] 对。 */
function firstCall(fetchMock: ReturnType<typeof vi.fn>): [string, RequestInit] {
  return fetchMock.mock.calls[0] as [string, RequestInit];
}

describe("plan 读端点接线", () => {
  it.each([
    ["计划集合", () => fetchPlans(), API_ROUTES.plans],
    ["计划线性视图", () => fetchPlanEntries("p-1"), apiPlanEntries("p-1")],
    [
      "无计划日程候选(scope=unplanned)",
      () => fetchUnplannedEntries(),
      `${API_ROUTES.calendarEntries}?scope=unplanned`,
    ],
  ])("%s:GET 指向端点词汇 URL", async (_label, invoke, url) => {
    const fetchMock = stubContractFetch();

    await invoke();

    const [fetchedUrl, init] = firstCall(fetchMock);
    expect(fetchedUrl).toBe(url);
    expect(init.method).toBeUndefined(); // 缺省 GET 由契约层补齐
    expect(init.body).toBeUndefined();
  });
});

describe("plan 写端点请求组装", () => {
  it.each([
    [
      "新建计划",
      () => createPlanRequest({ name: "考研数学" }),
      "POST",
      API_ROUTES.plans,
      { name: "考研数学" },
    ],
    [
      "重命名计划",
      () => renamePlanRequest("p-1", { name: "考研英语" }),
      "PUT",
      apiPlan("p-1"),
      { name: "考研英语" },
    ],
    [
      "删除计划",
      () => deletePlanRequest("p-1"),
      "DELETE",
      apiPlan("p-1"),
      undefined,
    ],
    [
      "收纳日程入计划",
      () => collectPlanEntry("p-1", "e-1"),
      "POST",
      apiPlanEntries("p-1"),
      { entryId: "e-1" },
    ],
    [
      "移出日程",
      () => removePlanEntryRequest("p-1", "e-1"),
      "DELETE",
      apiPlanEntry("p-1", "e-1"),
      undefined,
    ],
  ] as const)(
    "%s:%s 携带 JSON content-type 头并指向端点词汇 URL",
    async (_label, invoke, method, url, body) => {
      const fetchMock = stubContractFetch();

      await invoke();

      const [fetchedUrl, init] = firstCall(fetchMock);
      expect(fetchedUrl).toBe(url);
      expect(init.method).toBe(method);
      if (body === undefined) {
        expect(init.body).toBeUndefined();
      } else {
        expect(JSON.parse(init.body as string)).toEqual(body);
        expect(init.headers).toMatchObject({
          "Content-Type": "application/json",
        });
      }
    },
  );
});
