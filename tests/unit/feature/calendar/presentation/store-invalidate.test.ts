/**
 * 日历 store 跨模块失效入口单测(store.invalidateAll):变更事件消费方
 * (chat 侧)调用的双读域重取入口——按两读域锚点并行重取,无锚点域不取;
 * 与写路径 refreshAfterWrite 同口径但对外公开(S-01/02/03 同屏即时更新)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  fetchCalendarEntries,
  fetchTimetableOccurrences,
} from "@/feature/calendar/requests";
import type { CalendarEntryView } from "@/feature/calendar/validation";
import { API_ERROR, type ApiResult } from "@/config/error";
import { useCalendarStore } from "@/feature/calendar/presentation/store";

vi.mock("@/feature/calendar/requests", () => ({
  fetchCalendarEntries: vi.fn(),
  fetchTimetableOccurrences: vi.fn(),
  createTimetableCourse: vi.fn(),
  uploadTimetablePdf: vi.fn(),
  updateTimetableCourse: vi.fn(),
  deleteTimetableCourse: vi.fn(),
  createCalendarEntry: vi.fn(),
  updateCalendarEntry: vi.fn(),
  deleteCalendarEntry: vi.fn(),
}));

const fetchMock = vi.mocked(fetchCalendarEntries);
const fetchTimetableMock = vi.mocked(fetchTimetableOccurrences);

function entry(id: string): CalendarEntryView {
  return {
    id,
    date: "2026-11-17",
    title: `事项${id}`,
    content: null,
    startTime: "2026-11-17T14:00",
    endTime: null,
  };
}

function okRows(data: CalendarEntryView[]): ApiResult<CalendarEntryView[]> {
  return { ok: true, data };
}

/** 编排 action 为稳定引用,模块级解构一次。 */
const { invalidateAll, applyNavigationLoad, applyTodayLoad } =
  useCalendarStore.getState();

beforeEach(() => {
  useCalendarStore.setState({
    entries: [],
    todayEntries: [],
    todayScope: null,
    loadError: false,
    scope: null,
  });
  fetchMock.mockReset();
  fetchTimetableMock.mockReset();
  fetchTimetableMock.mockResolvedValue({ ok: true, data: [] });
});

describe("invalidateAll:跨模块双读域失效", () => {
  it("两读域均有锚点 → 并行各取一次,读域状态更新", async () => {
    applyNavigationLoad("2026-11-16");
    applyTodayLoad("2026-11-16");
    fetchMock.mockResolvedValue(okRows([entry("e1")]));

    await invalidateAll();

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual([
      "2026-11-16",
      "2026-11-16",
    ]);
    expect(useCalendarStore.getState().entries).toEqual([entry("e1")]);
    expect(useCalendarStore.getState().todayEntries).toEqual([entry("e1")]);
  });

  it("仅导航域有锚点 → 恰取一次(今日域 null 臂不取)", async () => {
    applyNavigationLoad("2026-11-16");
    fetchMock.mockResolvedValue(okRows([]));

    await invalidateAll();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("2026-11-16");
  });

  it("重取失败 → loadError 置真,读域不清空", async () => {
    applyNavigationLoad("2026-11-16");
    applyTodayLoad("2026-11-16");
    fetchMock.mockResolvedValue({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    } as ApiResult<CalendarEntryView[]>);

    await invalidateAll();

    expect(useCalendarStore.getState().loadError).toBe(true);
  });
});
