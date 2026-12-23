/**
 * 课表 store 读写编排单测(AXY-63 场景 T-23~T-26):
 * 双读域并行取普通条目 + 课程日程并合并展示项;任一读域失败落失败态;
 * 课程建/传/改/删成功后写后失效双读域重取,失败不刷新。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  createTimetableCourse,
  deleteTimetableCourse,
  fetchCalendarEntries,
  fetchTimetableOccurrences,
  updateTimetableCourse,
  uploadTimetablePdf,
} from "@/feature/calendar/requests";
import { API_ERROR } from "@/config/error";
import type {
  CalendarEntryView,
  TimetableOccurrenceView,
} from "@/feature/calendar/validation";
import { useCalendarStore } from "@/feature/calendar/presentation/store";

vi.mock("@/feature/calendar/requests", () => ({
  fetchCalendarEntries: vi.fn(),
  createCalendarEntry: vi.fn(),
  updateCalendarEntry: vi.fn(),
  deleteCalendarEntry: vi.fn(),
  fetchTimetableOccurrences: vi.fn(),
  createTimetableCourse: vi.fn(),
  uploadTimetablePdf: vi.fn(),
  updateTimetableCourse: vi.fn(),
  deleteTimetableCourse: vi.fn(),
}));

const fetchEntriesMock = vi.mocked(fetchCalendarEntries);
const fetchOccurrencesMock = vi.mocked(fetchTimetableOccurrences);
const createCourseMock = vi.mocked(createTimetableCourse);
const uploadMock = vi.mocked(uploadTimetablePdf);
const updateCourseMock = vi.mocked(updateTimetableCourse);
const deleteCourseMock = vi.mocked(deleteTimetableCourse);

const {
  load,
  loadToday,
  createTimetableCourse: createAction,
} = useCalendarStore.getState();

function entry(
  id: string,
  date: string,
  startTime: string | null,
): CalendarEntryView {
  return {
    id,
    date,
    title: `普通${id}`,
    content: null,
    startTime,
    endTime: startTime === null ? null : `${date}T10:00`,
  };
}

function occurrence(
  id: string,
  date: string,
  startTime: string,
): TimetableOccurrenceView {
  return {
    id: `${id}:${date}`,
    courseId: id,
    date,
    title: "高等数学",
    content: "场地:A101 教师:张三",
    startTime: `${date}T${startTime}`,
    endTime: `${date}T10:40`,
  };
}

const manualInput = {
  title: "高等数学",
  content: "场地:A101 教师:张三",
  weekday: 3,
  startTime: "08:00",
  endTime: "09:40",
  startWeek: 1,
  endWeek: 16,
  weekParity: "all" as const,
  firstWeekMonday: "2026-09-07",
};

beforeEach(() => {
  useCalendarStore.setState({
    entries: [],
    todayEntries: [],
    todayScope: null,
    loadError: false,
    scope: null,
  });
  fetchEntriesMock.mockReset();
  fetchOccurrencesMock.mockReset();
  createCourseMock.mockReset();
  uploadMock.mockReset();
  updateCourseMock.mockReset();
  deleteCourseMock.mockReset();
});

describe("双读域读：普通条目 + 课程日程合并展示", () => {
  it("load 并行取两条路径并按日期/开始时间合并;导航域状态含普通条目与课程日程", async () => {
    const e = entry("e1", "2026-09-09", "2026-09-09T14:00");
    const c = occurrence("c1", "2026-09-09", "08:00");
    fetchEntriesMock.mockResolvedValue({ ok: true, data: [e] });
    fetchOccurrencesMock.mockResolvedValue({ ok: true, data: [c] });

    const result = await load("2026-09-07");

    expect(fetchEntriesMock).toHaveBeenCalledWith("2026-09-07");
    expect(fetchOccurrencesMock).toHaveBeenCalledWith("2026-09-07");
    expect(result?.ok).toBe(true);
    expect(useCalendarStore.getState().entries).toEqual([c, e]);
    expect(useCalendarStore.getState().loadError).toBe(false);
  });

  it("课程日程读失败 → 导航域落失败态且不展示半份数据", async () => {
    fetchEntriesMock.mockResolvedValue({
      ok: true,
      data: [entry("e1", "2026-09-09", "2026-09-09T14:00")],
    });
    fetchOccurrencesMock.mockResolvedValue({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    });

    const result = await load("2026-09-07");

    expect(result?.ok).toBe(false);
    expect(useCalendarStore.getState().entries).toEqual([]);
    expect(useCalendarStore.getState().loadError).toBe(true);
  });

  it("今日读域同样合并课程日程", async () => {
    const e = entry("e1", "2026-09-09", "2026-09-09T14:00");
    const c = occurrence("c1", "2026-09-09", "08:00");
    fetchEntriesMock.mockResolvedValue({ ok: true, data: [e] });
    fetchOccurrencesMock.mockResolvedValue({ ok: true, data: [c] });

    await loadToday("2026-09-07");

    expect(useCalendarStore.getState().todayEntries).toEqual([c, e]);
  });

  it("并发竞态:快速翻周时前序双读响应后到,整体丢弃不覆盖新读域", async () => {
    let resolveOldEntries!: (value: unknown) => void;
    let resolveOldOccurrences!: (value: unknown) => void;
    const oldEntries = new Promise((resolve) => {
      resolveOldEntries = resolve;
    });
    const oldOccurrences = new Promise((resolve) => {
      resolveOldOccurrences = resolve;
    });
    fetchEntriesMock
      .mockReturnValueOnce(oldEntries as Promise<never>)
      .mockResolvedValueOnce({
        ok: true,
        data: [entry("new", "2026-09-16", "2026-09-16T14:00")],
      });
    fetchOccurrencesMock
      .mockReturnValueOnce(oldOccurrences as Promise<never>)
      .mockResolvedValueOnce({
        ok: true,
        data: [occurrence("new-c", "2026-09-16", "08:00")],
      });

    const loadOld = load("2026-09-07");
    const resultNew = await load("2026-09-14");
    resolveOldEntries({
      ok: true,
      data: [entry("old", "2026-09-09", "2026-09-09T14:00")],
    });
    resolveOldOccurrences({
      ok: true,
      data: [occurrence("old-c", "2026-09-09", "08:00")],
    });
    const resultOld = await loadOld;

    expect(resultOld).toBeNull();
    expect(resultNew?.ok).toBe(true);
    expect(useCalendarStore.getState().scope).toBe("2026-09-14");
    expect(useCalendarStore.getState().entries.map((item) => item.id)).toEqual([
      "new-c:2026-09-16",
      "new",
    ]);
  });
});

describe("课表写路径编排：成功即写后失效，失败不刷新", () => {
  it("createTimetableCourse 成功 → 调请求并按两读域锚点各重取(条目+课程日程)", async () => {
    useCalendarStore.getState().applyNavigationLoad("2026-09-07");
    useCalendarStore.getState().applyTodayLoad("2026-09-07");
    createCourseMock.mockResolvedValue({ ok: true });
    fetchEntriesMock.mockResolvedValue({ ok: true, data: [] });
    fetchOccurrencesMock.mockResolvedValue({ ok: true, data: [] });

    const result = await createAction(manualInput);

    expect(result).toEqual({ ok: true });
    expect(createCourseMock).toHaveBeenCalledWith(manualInput);
    expect(fetchEntriesMock).toHaveBeenCalledTimes(2);
    expect(fetchOccurrencesMock).toHaveBeenCalledTimes(2);
  });

  it("uploadTimetablePdf / updateTimetableCourse / deleteTimetableCourse 成功 → 各自请求并刷新", async () => {
    useCalendarStore.getState().applyNavigationLoad("2026-09-07");
    fetchEntriesMock.mockResolvedValue({ ok: true, data: [] });
    fetchOccurrencesMock.mockResolvedValue({ ok: true, data: [] });
    uploadMock.mockResolvedValue({ ok: true });
    updateCourseMock.mockResolvedValue({ ok: true });
    deleteCourseMock.mockResolvedValue({ ok: true });

    const uploadInput = {
      firstWeekMonday: "2026-09-07",
      dataUrl: "data:application/pdf;base64,JVBERi0xLjQ=",
    };
    await useCalendarStore.getState().importTimetablePdf(uploadInput);
    await useCalendarStore.getState().updateTimetableCourse("c1", {
      title: "高数",
      content: null,
      startTime: "09:00",
      endTime: "10:40",
    });
    await useCalendarStore.getState().deleteTimetableCourse("c1");

    expect(uploadMock).toHaveBeenCalledWith(uploadInput);
    expect(updateCourseMock).toHaveBeenCalledWith("c1", {
      title: "高数",
      content: null,
      startTime: "09:00",
      endTime: "10:40",
    });
    expect(deleteCourseMock).toHaveBeenCalledWith("c1");
    expect(fetchOccurrencesMock).toHaveBeenCalledTimes(3);
  });

  it("写失败(如 PDF 无法识别字段级错误) → 结果透传且不触发刷新", async () => {
    useCalendarStore.getState().applyNavigationLoad("2026-09-07");
    uploadMock.mockResolvedValue({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });

    const result = await useCalendarStore.getState().importTimetablePdf({
      firstWeekMonday: "2026-09-07",
      dataUrl: "data:application/pdf;base64,JVBERi0xLjQ=",
    });

    expect(result).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
    expect(fetchEntriesMock).not.toHaveBeenCalled();
    expect(fetchOccurrencesMock).not.toHaveBeenCalled();
  });
});
