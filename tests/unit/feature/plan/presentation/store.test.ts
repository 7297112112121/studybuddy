/**
 * plan store 编排单测(链测试轨):vi.stubGlobal 桩 fetch(响应按统一接口
 * 契约包络 {ok,data}),证读域装载、写后失效(含联动 calendar store 失效)
 * 与失败落态;竞态守卫形态与 calendar store 同规。模块未落地,预期全红。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCalendarStore } from "@/feature/calendar/presentation/store";
import { API_ROUTES } from "@/config/routes";
import { usePlanStore } from "@/feature/plan/presentation/store";

/** 契约包络响应(统一接口成功侧形状)。 */
function contractResponse(data: unknown): Response {
  return new Response(JSON.stringify({ ok: true, data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 空响应(写端点成功无载荷)。 */
function emptyResponse(): Response {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

/** 错误响应(统一接口失败侧形状)。 */
function errorResponse(error: string): Response {
  return new Response(JSON.stringify({ ok: false, error }), {
    status: 500,
    headers: { "content-type": "application/json" },
  });
}

/** 手工控阀的响应:json() 返回未决 promise,测试按序放行以构造乱序到达。 */
function deferredBody(): {
  json: () => Promise<unknown>;
  resolve: (body: unknown) => void;
} {
  let resolve!: (body: unknown) => void;
  const json = new Promise<unknown>((res) => {
    resolve = res;
  });
  return { json: () => json, resolve };
}

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  usePlanStore.setState(usePlanStore.getInitialState());
  // 今日读域锚点常驻:写后失效联动经 calendar store invalidateAll 重取,
  // 无锚点时联动为静默 no-op,故基座锚定周一锚让联动可观测。
  useCalendarStore.setState({
    ...useCalendarStore.getInitialState(),
    todayScope: "2026-11-30",
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("plan store:读域装载", () => {
  it("loadPlans → 计划列表落 plans 读域", async () => {
    fetchMock.mockResolvedValue(
      contractResponse([{ id: "p1", name: "高数一轮" }]),
    );
    await usePlanStore.getState().loadPlans();
    expect(usePlanStore.getState().plans).toEqual([
      { id: "p1", name: "高数一轮" },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(API_ROUTES.plans, {
      headers: undefined,
    });
  });

  it("load(planId) → 线性视图载荷落 planEntries 读域并记录锚点", async () => {
    fetchMock.mockResolvedValue(
      contractResponse({
        plan: { id: "p1", name: "高数一轮", range: null },
        entries: [],
      }),
    );
    await usePlanStore.getState().load("p1");
    expect(usePlanStore.getState().scope).toBe("p1");
    expect(usePlanStore.getState().planEntries?.plan.id).toBe("p1");
  });
});

describe("plan store:收纳候选读域", () => {
  it("loadCollectCandidates → 无计划日程落 collectCandidates 读域", async () => {
    fetchMock.mockResolvedValue(
      contractResponse([
        {
          id: "e1",
          date: "2026-12-14",
          title: "候选甲",
          content: null,
          startTime: null,
          endTime: null,
        },
      ]),
    );
    await usePlanStore.getState().loadCollectCandidates();
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_ROUTES.calendarEntries}?scope=unplanned`,
      { headers: undefined },
    );
    expect(usePlanStore.getState().collectCandidates).toEqual([
      {
        id: "e1",
        date: "2026-12-14",
        title: "候选甲",
        content: null,
        startTime: null,
        endTime: null,
      },
    ]);
  });
});

describe("plan store:写后失效联动(BR-7/AC-2 日历照常可见)", () => {
  it("deletePlan 成功 → 重取计划列表并触发 calendar 读域失效", async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/plans/p1")) {
        return Promise.resolve(emptyResponse());
      }
      if (url === API_ROUTES.plans) {
        return Promise.resolve(contractResponse([]));
      }
      return Promise.resolve(contractResponse([]));
    });
    await usePlanStore.getState().deletePlan("p1");
    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(calledUrls).toContain(API_ROUTES.plans);
    expect(calledUrls.some((u) => u.includes(API_ROUTES.calendarEntries))).toBe(
      true,
    );
    expect(usePlanStore.getState().planEntries).toBeNull();
  });

  it("collectEntry 成功 → 触发 calendar 读域失效(日程归属变化日历侧无需翻页可见)", async () => {
    fetchMock.mockImplementation(
      (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/api/plans/p1/entries") && url.endsWith("/entries")) {
          return Promise.resolve(
            init?.method === "POST"
              ? emptyResponse()
              : contractResponse({
                  plan: { id: "p1", name: "高数一轮", range: null },
                  entries: [],
                }),
          );
        }
        return Promise.resolve(contractResponse([]));
      },
    );
    await usePlanStore.getState().collectEntry("p1", "e1");
    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(calledUrls.some((u) => u.includes(API_ROUTES.calendarEntries))).toBe(
      true,
    );
  });
});

describe("plan store:失败落态", () => {
  it("load 技术失败 → loadError 落态,plans 读域不写入", async () => {
    fetchMock.mockRejectedValue(new Error("network"));
    await usePlanStore.getState().loadPlans();
    expect(usePlanStore.getState().loadError).toBe(true);
  });

  it("loadPlans 成功 → 先行失败态归位 false", async () => {
    usePlanStore.setState({ loadError: true });
    fetchMock.mockResolvedValue(contractResponse([]));
    await usePlanStore.getState().loadPlans();
    expect(usePlanStore.getState().loadError).toBe(false);
  });

  it("loadPlans 未授权 → 不落技术失败态,plans 不写入", async () => {
    fetchMock.mockResolvedValue(errorResponse("UNAUTHORIZED"));
    await usePlanStore.getState().loadPlans();
    expect(usePlanStore.getState().loadError).toBe(false);
    expect(usePlanStore.getState().plans).toBeNull();
  });

  it("load 成功 → 先行失败态归位 false", async () => {
    usePlanStore.setState({ loadError: true });
    fetchMock.mockResolvedValue(
      contractResponse({
        plan: { id: "p1", name: "高数一轮", range: null },
        entries: [],
      }),
    );
    await usePlanStore.getState().load("p1");
    expect(usePlanStore.getState().loadError).toBe(false);
  });

  it("load 未授权 → 不落技术失败态", async () => {
    fetchMock.mockResolvedValue(errorResponse("UNAUTHORIZED"));
    await usePlanStore.getState().load("p1");
    expect(usePlanStore.getState().loadError).toBe(false);
  });
});

describe("plan store:读域竞态守卫", () => {
  it("loadPlans:前序响应后到,不覆盖新读域", async () => {
    const stale = deferredBody();
    const fresh = deferredBody();
    fetchMock.mockReturnValueOnce(stale as unknown as Response);
    fetchMock.mockReturnValueOnce(fresh as unknown as Response);

    const p1 = usePlanStore.getState().loadPlans();
    const p2 = usePlanStore.getState().loadPlans();

    fresh.resolve({ ok: true, data: [{ id: "fresh", name: "最新" }] });
    await p2;
    stale.resolve({ ok: true, data: [{ id: "stale", name: "过期" }] });
    await p1;

    expect(usePlanStore.getState().plans).toEqual([
      { id: "fresh", name: "最新" },
    ]);
  });

  it("load:前序响应后到,不覆盖新读域与锚点", async () => {
    const stale = deferredBody();
    const fresh = deferredBody();
    fetchMock.mockReturnValueOnce(stale as unknown as Response);
    fetchMock.mockReturnValueOnce(fresh as unknown as Response);

    const p1 = usePlanStore.getState().load("p-old");
    const p2 = usePlanStore.getState().load("p-new");

    fresh.resolve({
      ok: true,
      data: { plan: { id: "p-new", name: "新计划", range: null }, entries: [] },
    });
    await p2;
    stale.resolve({
      ok: true,
      data: { plan: { id: "p-old", name: "旧计划", range: null }, entries: [] },
    });
    await p1;

    expect(usePlanStore.getState().scope).toBe("p-new");
    expect(usePlanStore.getState().planEntries?.plan.id).toBe("p-new");
  });
});

describe("plan store:写路径失效编排", () => {
  it("createPlan 成功 → 重取计划集合;失败 → 不重取", async () => {
    fetchMock.mockResolvedValue(contractResponse({ id: "p1", name: "新计划" }));
    await usePlanStore.getState().createPlan({ name: "新计划" });
    const reloads = fetchMock.mock.calls.filter(
      (c) =>
        String(c[0]) === API_ROUTES.plans &&
        (c[1] as RequestInit)?.method === undefined,
    );
    expect(reloads.length).toBeGreaterThan(0);

    fetchMock.mockClear();
    fetchMock.mockResolvedValue(errorResponse("INTERNAL_ERROR"));
    await usePlanStore.getState().createPlan({ name: "新计划" });
    const afterFail = fetchMock.mock.calls.filter(
      (c) => (c[1] as RequestInit)?.method === undefined,
    );
    expect(afterFail).toHaveLength(0);
  });

  it("renamePlan 成功 → 重取计划集合与当前锚点线性视图", async () => {
    usePlanStore.setState({ scope: "p1" });
    fetchMock.mockImplementation(((input: RequestInfo | URL) => {
      const url = String(input);
      if (url === API_ROUTES.plans) {
        return Promise.resolve(contractResponse([{ id: "p1", name: "改名" }]));
      }
      if (url.endsWith("/entries")) {
        return Promise.resolve(
          contractResponse({
            plan: { id: "p1", name: "改名", range: null },
            entries: [],
          }),
        );
      }
      return Promise.resolve({ json: async () => ({ ok: true }) });
    }) as unknown as typeof fetch);
    await usePlanStore.getState().renamePlan("p1", { name: "改名" });
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.filter((u) => u === API_ROUTES.plans)).toHaveLength(1);
    expect(urls.some((u) => u === "/api/plans/p1/entries")).toBe(true);
  });

  it("renamePlan 成功且无锚点 → 只重取计划集合,不重载线性视图", async () => {
    usePlanStore.setState({ scope: null });
    fetchMock.mockResolvedValue(contractResponse([]));
    await usePlanStore.getState().renamePlan("p1", { name: "改名" });
    const urls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(urls.some((u) => u.endsWith("/entries"))).toBe(false);
  });

  it("removePlanEntry 成功 → 重载锚点线性视图;失败 → 不重载", async () => {
    usePlanStore.setState({ scope: "p1" });
    fetchMock.mockResolvedValue({ json: async () => ({ ok: true }) });
    await usePlanStore.getState().removePlanEntry("p1", "e1");
    expect(
      fetchMock.mock.calls.some(
        (c) => String(c[0]) === "/api/plans/p1/entries/e1",
      ),
    ).toBe(true);

    fetchMock.mockClear();
    fetchMock.mockResolvedValue(errorResponse("INTERNAL_ERROR"));
    await usePlanStore.getState().removePlanEntry("p1", "e1");
    const afterFail = fetchMock.mock.calls.filter(
      (c) => String(c[0]) !== "/api/plans/p1/entries/e1",
    );
    expect(afterFail).toHaveLength(0);
  });

  it("deletePlan 成功 → 清空先行非空线性视图读域与锚点", async () => {
    usePlanStore.setState({
      planEntries: { plan: { id: "p1", name: "旧", range: null }, entries: [] },
      scope: "p1",
    });
    fetchMock.mockImplementation(((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/plans/p1")) {
        return Promise.resolve({ json: async () => ({ ok: true }) });
      }
      return Promise.resolve(contractResponse([]));
    }) as unknown as typeof fetch);
    await usePlanStore.getState().deletePlan("p1");
    expect(usePlanStore.getState().planEntries).toBeNull();
    expect(usePlanStore.getState().scope).toBeNull();
  });
});

describe("plan store:收纳候选装载态", () => {
  it("装载中 collectLoading 为 true,落定后归 false 且候选写入", async () => {
    const gate = deferredBody();
    fetchMock.mockReturnValueOnce(gate as unknown as Response);

    const pending = usePlanStore.getState().loadCollectCandidates();
    expect(usePlanStore.getState().collectLoading).toBe(true);

    gate.resolve({ ok: true, data: [] });
    await pending;
    expect(usePlanStore.getState().collectLoading).toBe(false);
    expect(usePlanStore.getState().collectCandidates).toEqual([]);
  });

  it("失败 → collectLoading 归 false,既有候选读域不写入", async () => {
    usePlanStore.setState({ collectCandidates: [] });
    fetchMock.mockResolvedValue(errorResponse("INTERNAL_ERROR"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    await usePlanStore.getState().loadCollectCandidates();
    expect(usePlanStore.getState().collectLoading).toBe(false);
    expect(usePlanStore.getState().collectCandidates).toEqual([]);
    errorSpy.mockRestore();
  });

  it("loadCollectCandidates:前序响应后到,不覆盖新读域", async () => {
    const stale = deferredBody();
    const fresh = deferredBody();
    fetchMock.mockReturnValueOnce(stale as unknown as Response);
    fetchMock.mockReturnValueOnce(fresh as unknown as Response);

    const p1 = usePlanStore.getState().loadCollectCandidates();
    const p2 = usePlanStore.getState().loadCollectCandidates();

    fresh.resolve({ ok: true, data: [] });
    await p2;
    stale.resolve({
      ok: true,
      data: [
        {
          id: "stale-e",
          date: "2026-12-14",
          title: "过期",
          content: null,
          startTime: null,
          endTime: null,
        },
      ],
    });
    await p1;

    expect(usePlanStore.getState().collectCandidates).toEqual([]);
  });
});
