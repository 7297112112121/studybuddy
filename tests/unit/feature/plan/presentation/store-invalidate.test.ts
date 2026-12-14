/**
 * 计划 store 跨模块失效入口单测(store.invalidateAll):变更事件消费方
 * (chat 侧)调用的多读域重取入口——plans 恒取;线性视图按 scope 锚点取;
 * 收纳候选仅已装载时取;无锚点域不取(S-01~S-05 同屏即时更新)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { API_ERROR, type ApiResult } from "@/config/error";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import {
  fetchPlanEntries,
  fetchPlans,
  fetchUnplannedEntries,
} from "@/feature/plan/requests";
import type { PlanEntriesView, PlanView } from "@/feature/plan/validation";
import { usePlanStore } from "@/feature/plan/presentation/store";

vi.mock("@/feature/plan/requests", () => ({
  fetchPlans: vi.fn(),
  fetchPlanEntries: vi.fn(),
  fetchUnplannedEntries: vi.fn(),
  createPlanRequest: vi.fn(),
  renamePlanRequest: vi.fn(),
  deletePlanRequest: vi.fn(),
  collectPlanEntry: vi.fn(),
  removePlanEntryRequest: vi.fn(),
}));

const fetchPlansMock = vi.mocked(fetchPlans);
const fetchPlanEntriesMock = vi.mocked(fetchPlanEntries);
const fetchUnplannedMock = vi.mocked(fetchUnplannedEntries);

const plansFixture: PlanView[] = [
  { id: "plan-1", name: "三周复习计划" },
  { id: "plan-2", name: "考研冲刺" },
];

const entriesFixture: PlanEntriesView = {
  plan: { id: "plan-1", name: "三周复习计划", range: null },
  entries: [],
};

const candidatesFixture: CalendarEntryView[] = [
  {
    id: "entry-1",
    date: "2026-12-16",
    title: "散落日程",
    content: null,
    startTime: null,
    endTime: null,
  },
];

function okPlans(data: PlanView[]): ApiResult<PlanView[]> {
  return { ok: true, data };
}

function okEntries(data: PlanEntriesView): ApiResult<PlanEntriesView> {
  return { ok: true, data };
}

function okCandidates(
  data: CalendarEntryView[],
): ApiResult<CalendarEntryView[]> {
  return { ok: true, data };
}

beforeEach(() => {
  usePlanStore.setState({
    plans: null,
    planEntries: null,
    scope: null,
    loadError: false,
    collectCandidates: null,
    collectLoading: false,
  });
  fetchPlansMock.mockReset();
  fetchPlanEntriesMock.mockReset();
  fetchUnplannedMock.mockReset();
  fetchPlansMock.mockResolvedValue(okPlans(plansFixture));
  fetchPlanEntriesMock.mockResolvedValue(okEntries(entriesFixture));
  fetchUnplannedMock.mockResolvedValue(okCandidates(candidatesFixture));
});

describe("invalidateAll:跨模块多读域失效(S-01~S-05)", () => {
  it("计划集合恒重取;三读域均有锚点 → 各取一次,读域状态更新", async () => {
    await usePlanStore.getState().load("plan-1");
    await usePlanStore.getState().loadCollectCandidates();
    fetchPlansMock.mockClear();
    fetchPlanEntriesMock.mockClear();
    fetchUnplannedMock.mockClear();

    await usePlanStore.getState().invalidateAll();

    expect(fetchPlansMock).toHaveBeenCalledTimes(1);
    expect(fetchPlanEntriesMock).toHaveBeenCalledTimes(1);
    expect(fetchPlanEntriesMock).toHaveBeenCalledWith("plan-1");
    expect(fetchUnplannedMock).toHaveBeenCalledTimes(1);
    expect(usePlanStore.getState().plans).toEqual(plansFixture);
    expect(usePlanStore.getState().planEntries).toEqual(entriesFixture);
    expect(usePlanStore.getState().collectCandidates).toEqual(
      candidatesFixture,
    );
  });

  it("初始态(无 scope、候选未装载)→ 恰取一次(仅计划集合)", async () => {
    await usePlanStore.getState().invalidateAll();

    expect(fetchPlansMock).toHaveBeenCalledTimes(1);
    expect(fetchPlanEntriesMock).not.toHaveBeenCalled();
    expect(fetchUnplannedMock).not.toHaveBeenCalled();
  });

  it("重取失败 → loadError 置真,既有读域不清空", async () => {
    await usePlanStore.getState().load("plan-1");
    fetchPlansMock.mockResolvedValue({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    } as ApiResult<PlanView[]>);
    fetchPlansMock.mockClear();

    await usePlanStore.getState().invalidateAll();

    expect(usePlanStore.getState().loadError).toBe(true);
    expect(usePlanStore.getState().planEntries).toEqual(entriesFixture);
  });

  it("scope 锚点已消失(AI 删除当前计划,小修正 2026-12-14)→ 与写路径同口径清空线性视图读域,不再取已删计划 entries", async () => {
    await usePlanStore.getState().load("plan-gone");
    fetchPlansMock.mockClear();
    fetchPlanEntriesMock.mockClear();

    await usePlanStore.getState().invalidateAll();

    expect(usePlanStore.getState().scope).toBeNull();
    expect(usePlanStore.getState().planEntries).toBeNull();
    expect(fetchPlanEntriesMock).not.toHaveBeenCalled();
  });
});
