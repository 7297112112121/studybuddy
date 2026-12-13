/**
 * plan store 编排单测(链测试轨):vi.stubGlobal 桩 fetch(响应按统一接口
 * 契约包络 {ok,data}),证读域装载、写后失效(含联动 calendar store 失效)
 * 与失败落态;竞态守卫形态与 calendar store 同规。模块未落地,预期全红。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useCalendarStore } from "@/feature/calendar/presentation/store";
import { API_ROUTES } from "@/config/routes";
import { usePlanStore } from "@/feature/plan/presentation/store";

const ORIGIN = "http://localhost";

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
    expect(fetchMock).toHaveBeenCalledWith(
      `${ORIGIN}${API_ROUTES.plans}`,
      undefined,
    );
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
      `${ORIGIN}${API_ROUTES.calendarEntries}?scope=unplanned`,
      undefined,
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
      if (url === `${ORIGIN}${API_ROUTES.plans}`) {
        return Promise.resolve(contractResponse([]));
      }
      return Promise.resolve(contractResponse([]));
    });
    await usePlanStore.getState().deletePlan("p1");
    const calledUrls = fetchMock.mock.calls.map((c) => String(c[0]));
    expect(calledUrls).toContain(`${ORIGIN}${API_ROUTES.plans}`);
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
});
