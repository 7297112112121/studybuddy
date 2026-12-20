/**
 * 日历页组合层测试(src/feature/calendar/presentation/components/CalendarPageClient.tsx):
 * 读域契约失败分派(retry 链)——load 返回 null(过期丢弃)或成功契约不
 * 派发失败,失败契约派发 handleApiFailure;今日域装载锚定真实今天;读域
 * 派生与编辑卡开合、点日跳转、新建落点经子件桩 props 断言接线。新建落点
 * 双臂依赖真实时钟,按纪律「禁 mock 时钟」以真实今天推算期望值(今天在
 * 查看周落今天,否则落查看周周一)。store 兼用选择器订阅与 getState,桩
 * 形状为 Object.assign(vi.fn(sel=>sel(state)),{getState});组合层子件桩
 * 接(相邻层)并捕获 props,仅证组合行为。
 */
import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { API_ERROR } from "@/config/error";
import { localToday } from "@/util/date";
import CalendarPageClient from "@/feature/calendar/presentation/components/CalendarPageClient";
import calendarMessages from "@/share/locales/zh-CN/calendar.json";
import type { CalendarEntryView } from "@/feature/calendar/validation";

const storeState = vi.hoisted(() => ({
  entries: [] as unknown[],
  todayEntries: [] as unknown[],
  loadError: false,
}));
const loadMock = vi.hoisted(() => vi.fn());
const loadTodayMock = vi.hoisted(() => vi.fn());
const pushMock = vi.hoisted(() => vi.fn());
const handleApiFailure = vi.hoisted(() => {
  const fn = vi.fn();
  fn.mockResolvedValue(undefined);
  return fn;
});
// 失败 handler 桩切换:默认恒返同一 mock;开 fresh 后每次渲染发新 handler
// 入队,供「分派挂接最新 handler」的依赖记忆断言
const failureHandlerCtl = vi.hoisted(() => ({
  fresh: false,
  queue: [] as ReturnType<typeof vi.fn>[],
}));
// 组合层子件桩捕获的 props 序列(相邻层桩接,本文件只证组合行为)
const childProps = vi.hoisted(() => ({
  weekView: [] as Record<string, unknown>[],
  miniMonthCard: [] as Record<string, unknown>[],
  agendaSideCard: [] as Record<string, unknown>[],
  dialog: [] as Record<string, unknown>[],
}));
// 迷你月历桩挂载日志:useRef 判首渲染,key 变化重挂载会再次记录
const miniMonthMounts = vi.hoisted(() => [] as unknown[]);

vi.mock("@/feature/calendar/presentation/store", () => ({
  useCalendarStore: Object.assign(
    vi.fn((sel: (s: typeof storeState) => unknown) => sel(storeState)),
    {
      getState: () => ({ load: loadMock, loadToday: loadTodayMock }),
    },
  ),
}));
vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: () => {
    if (!failureHandlerCtl.fresh) return handleApiFailure;
    const fn = vi.fn();
    fn.mockResolvedValue(undefined);
    failureHandlerCtl.queue.push(fn);
    return fn;
  },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn() }),
}));
// 组合层子件桩接(相邻层):捕获 props 供接线断言,渲染本体为 null
vi.mock("@/feature/calendar/presentation/components/WeekView", () => ({
  default: (props: Record<string, unknown>) => {
    childProps.weekView.push(props);
    return null;
  },
}));
vi.mock("@/feature/calendar/presentation/components/MiniMonthCard", () => ({
  default: function StubMiniMonthCard(props: Record<string, unknown>) {
    const mounted = React.useRef(false);
    if (!mounted.current) {
      mounted.current = true;
      miniMonthMounts.push(props.weekStart);
    }
    childProps.miniMonthCard.push(props);
    return null;
  },
}));
vi.mock("@/feature/calendar/presentation/components/AgendaSideCard", () => ({
  default: (props: Record<string, unknown>) => {
    childProps.agendaSideCard.push(props);
    return null;
  },
}));
vi.mock("@/feature/calendar/presentation/components/WeekEntryDialog", () => ({
  default: (props: Record<string, unknown>) => {
    childProps.dialog.push(props);
    return null;
  },
}));
vi.mock("@/feature/plan/presentation/components/PlanView", () => ({
  PlanView: () => null,
}));

import {
  addWeeks,
  buildWeekDays,
  weekStartFor,
} from "@/feature/calendar/domain/week";

beforeEach(() => {
  storeState.entries = [];
  storeState.todayEntries = [];
  storeState.loadError = false;
  loadMock.mockReset();
  loadMock.mockResolvedValue(null);
  loadTodayMock.mockReset();
  loadTodayMock.mockResolvedValue(undefined);
  pushMock.mockReset();
  handleApiFailure.mockClear();
  failureHandlerCtl.fresh = false;
  failureHandlerCtl.queue.length = 0;
  for (const list of Object.values(childProps)) list.length = 0;
  miniMonthMounts.length = 0;
});

afterEach(cleanup);

/** 今天带时间的条目 / 今天无时间的条目 / 其他日条目(今日卡过滤锚)。 */
function entryOf(partial: Partial<CalendarEntryView>): CalendarEntryView {
  const date = partial.date ?? localToday();
  const withDate = (value: string | null | undefined): string | null =>
    value == null || value.includes("T") ? (value ?? null) : `${date}T${value}`;
  return {
    id: partial.id ?? "e-1",
    date,
    title: partial.title ?? "条目",
    content: null,
    startTime: withDate(partial.startTime),
    endTime: withDate(partial.endTime),
  };
}

function renderPage(params: Record<string, string> = {}) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <CalendarPageClient params={params} />
    </NextIntlClientProvider>,
  );
}

describe("读域契约失败分派(retry 链)", () => {
  it("load 返回 null(过期丢弃)→ 不派发失败", async () => {
    loadMock.mockResolvedValue(null);

    renderPage();
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));

    expect(handleApiFailure).not.toHaveBeenCalled();
  });

  it("load 返回成功契约 → 不派发失败", async () => {
    loadMock.mockResolvedValue({ ok: true, data: [] });

    renderPage();
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));

    expect(handleApiFailure).not.toHaveBeenCalled();
  });

  it("load 返回失败契约 → 以原契约结果派发 handleApiFailure(带空呈现动作)", async () => {
    const failure = { ok: false, error: API_ERROR.LOAD_FAILED };
    loadMock.mockResolvedValue(failure);

    renderPage();

    await waitFor(() => expect(handleApiFailure).toHaveBeenCalledTimes(1));
    expect(handleApiFailure.mock.calls[0][0]).toEqual(failure);
    expect(handleApiFailure.mock.calls[0][1]).toEqual({
      onFailure: expect.any(Function),
    });
  });
});

describe("今日域装载与读域派生接线", () => {
  it("loadToday 锚定今天所在周;今日卡只收今日带时条目,未安排卡只收无时条目", async () => {
    const scheduled = entryOf({ id: "e-a", startTime: "08:00" });
    const todayUntimed = entryOf({ id: "e-b" });
    const otherDay = entryOf({
      id: "e-c",
      date: "2026-01-15",
      startTime: "09:00",
    });
    const unscheduled = entryOf({ id: "e-d", date: "2026-01-16" });
    storeState.todayEntries = [scheduled, todayUntimed, otherDay];
    storeState.entries = [unscheduled, scheduled];

    renderPage();

    await waitFor(() =>
      expect(loadTodayMock).toHaveBeenCalledWith(weekStartFor(localToday())),
    );
    await waitFor(() => {
      expect(childProps.agendaSideCard.at(-1)?.["todayEntries"]).toEqual([
        scheduled,
      ]);
      expect(childProps.agendaSideCard.at(-1)?.["unscheduledEntries"]).toEqual([
        unscheduled,
      ]);
    });
  });

  it("loadFailed 透传周视图与未安排卡失败态", async () => {
    storeState.loadError = true;

    renderPage();

    await waitFor(() => {
      expect(childProps.weekView.at(-1)?.["loadFailed"]).toBe(true);
      expect(childProps.agendaSideCard.at(-1)?.["loadFailed"]).toBe(true);
    });
  });

  it("周锚随 params 定位:days/迷你月历周锚与今日高亮按查看周派生", async () => {
    const week = weekStartFor(localToday());

    renderPage({ week });

    await waitFor(() => {
      expect(childProps.weekView.at(-1)?.["days"]).toEqual(
        buildWeekDays(week, localToday()),
      );
      expect(childProps.miniMonthCard.at(-1)?.["weekStart"]).toBe(week);
      expect(childProps.miniMonthCard.at(-1)?.["weekDates"]).toEqual(
        buildWeekDays(week, localToday()).map((d) => d.date),
      );
      expect(childProps.miniMonthCard.at(-1)?.["today"]).toBe(localToday());
      expect(childProps.agendaSideCard.at(-1)?.["today"]).toBe(localToday());
    });
  });

  it("页题渲染日历域文案", () => {
    renderPage();

    expect(screen.getByText("日程日历")).toBeTruthy();
  });

  it("store 读域更新随渲染刷新两卡(记忆依赖不驻旧值)", async () => {
    const week = weekStartFor(localToday());
    const scheduled = entryOf({ id: "e-a", startTime: "08:00" });
    const unscheduled = entryOf({ id: "e-d", date: "2026-01-16" });

    const view = renderPage({ week });
    storeState.todayEntries = [scheduled];
    storeState.entries = [unscheduled];
    act(() =>
      view.rerender(
        <NextIntlClientProvider
          locale="zh-CN"
          messages={{ calendar: calendarMessages }}
        >
          <CalendarPageClient params={{ week }} />
        </NextIntlClientProvider>,
      ),
    );

    expect(childProps.agendaSideCard.at(-1)?.["todayEntries"]).toEqual([
      scheduled,
    ]);
    expect(childProps.agendaSideCard.at(-1)?.["unscheduledEntries"]).toEqual([
      unscheduled,
    ]);
  });

  it("查看周变化重新装载导航域(记忆依赖随锚更新)", async () => {
    const w0 = weekStartFor(localToday());
    const w2 = [1, 2, 3, 4, 5, 6]
      .map((d) => addWeeks(w0, d))
      .find((w) => w.slice(0, 7) !== w0.slice(0, 7))!;

    const view = renderPage({ week: w0 });
    await waitFor(() => expect(loadMock).toHaveBeenCalledWith(w0));

    act(() =>
      view.rerender(
        <NextIntlClientProvider
          locale="zh-CN"
          messages={{ calendar: calendarMessages }}
        >
          <CalendarPageClient params={{ week: w2 }} />
        </NextIntlClientProvider>,
      ),
    );

    await waitFor(() => expect(loadMock).toHaveBeenLastCalledWith(w2));
    expect(loadMock).toHaveBeenCalledTimes(2);
  });

  it("读域失败分派挂接最新 failure handler(记忆依赖)", async () => {
    failureHandlerCtl.fresh = true;
    loadMock.mockResolvedValue({ ok: false, error: API_ERROR.LOAD_FAILED });
    const w0 = weekStartFor(localToday());
    const w2 = [1, 2, 3, 4, 5, 6]
      .map((d) => addWeeks(w0, d))
      .find((w) => w.slice(0, 7) !== w0.slice(0, 7))!;

    const view = renderPage({ week: w0 });
    await waitFor(() =>
      expect(failureHandlerCtl.queue[0]).toHaveBeenCalledTimes(1),
    );

    act(() =>
      view.rerender(
        <NextIntlClientProvider
          locale="zh-CN"
          messages={{ calendar: calendarMessages }}
        >
          <CalendarPageClient params={{ week: w2 }} />
        </NextIntlClientProvider>,
      ),
    );

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      expect(failureHandlerCtl.queue.at(-1)).toHaveBeenCalledTimes(1);
    });
    expect(failureHandlerCtl.queue[0]).toHaveBeenCalledTimes(1);
  });
});

describe("计划视图高度锁定", () => {
  it("切到计划视图 → main 锁视口高度且溢出隐藏;日历视图不锁", () => {
    const view = renderPage();
    const main = view.container.querySelector("main");
    expect(main?.className).not.toContain("h-[calc(100dvh-4rem)]");

    fireEvent.click(screen.getByRole("button", { name: "计划视图" }));

    expect(main?.className).toContain("h-[calc(100dvh-4rem)]");
    expect(main?.className).toContain("overflow-hidden");
  });
});

describe("周视图重试接线", () => {
  it("重试 → 重新装载导航域并派发失败契约", async () => {
    loadMock.mockResolvedValue({ ok: false, error: API_ERROR.LOAD_FAILED });

    renderPage();
    await waitFor(() => expect(handleApiFailure).toHaveBeenCalledTimes(1));
    const onRetry = childProps.weekView.at(-1)?.["onRetry"] as () => void;

    act(() => onRetry());

    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(handleApiFailure).toHaveBeenCalledTimes(2));
  });
});

describe("点日跳转与编辑卡开合接线", () => {
  it("迷你月历点日 → 路由跳该日所在周", async () => {
    renderPage();
    const onSelect = childProps.miniMonthCard.at(-1)?.["onSelect"] as (
      date: string,
    ) => void;

    act(() => onSelect("2026-12-09"));

    expect(pushMock).toHaveBeenCalledWith(
      `/calendar?week=${weekStartFor("2026-12-09")}`,
    );
  });

  it("周网格槽位新建 → create 模式带槽预填(默认时长 1 小时)", async () => {
    renderPage();
    const onCreate = childProps.weekView.at(-1)?.["onCreate"] as (
      date: string,
      slotMinutes: number,
    ) => void;

    act(() => onCreate("2026-12-09", 90));

    expect(childProps.dialog.at(-1)?.["state"]).toEqual({
      mode: "create",
      date: "2026-12-09",
      prefillStart: "2026-12-09T01:30",
      prefillEnd: "2026-12-09T02:30",
    });
  });

  it("标题按钮新建落点:今天在查看周落今天(AXY-34 BR-04)", async () => {
    const week = weekStartFor(localToday());

    renderPage({ week });
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "新建日程" }));

    expect(childProps.dialog.at(-1)?.["state"]).toEqual({
      mode: "create",
      date: localToday(),
      prefillStart: "",
      prefillEnd: "",
    });
  });

  it("标题按钮新建落点:今天不在查看周落查看周周一(AXY-34 BR-04)", async () => {
    const week = addWeeks(weekStartFor(localToday()), 1);

    renderPage({ week });
    await waitFor(() => expect(loadMock).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: "新建日程" }));

    expect(childProps.dialog.at(-1)?.["state"]).toEqual({
      mode: "create",
      date: week,
      prefillStart: "",
      prefillEnd: "",
    });
  });

  it("今日卡/周网格编辑 → edit 模式带原条目;关卡回 null", async () => {
    const target = entryOf({ id: "e-x", startTime: "10:00", endTime: "11:00" });
    storeState.entries = [target];

    renderPage();
    const onEdit = childProps.weekView.at(-1)?.["onEdit"] as (
      e: unknown,
    ) => void;

    act(() => onEdit(target));
    expect(childProps.dialog.at(-1)?.["state"]).toEqual({
      mode: "edit",
      entry: target,
    });

    const onClose = childProps.dialog.at(-1)?.["onClose"] as () => void;
    act(() => onClose());
    expect(childProps.dialog.at(-1)?.["state"]).toBeNull();
  });

  it("迷你月历跨月翻周重挂载(key 绑查看月),同月翻周不重挂载", () => {
    const w0 = weekStartFor(localToday());
    // 同月相邻周一:前后一周必有其一仍在当月(每月含 4~5 个周一)
    const w1 =
      addWeeks(w0, 1).slice(0, 7) === w0.slice(0, 7)
        ? addWeeks(w0, 1)
        : addWeeks(w0, -1);
    // 跨月落点:当月不可能吞下 +6 周
    const w2 = [1, 2, 3, 4, 5, 6]
      .map((d) => addWeeks(w0, d))
      .find((w) => w.slice(0, 7) !== w0.slice(0, 7))!;

    const view = renderPage({ week: w0 });
    expect(miniMonthMounts).toEqual([w0]);

    act(() =>
      view.rerender(
        <NextIntlClientProvider
          locale="zh-CN"
          messages={{ calendar: calendarMessages }}
        >
          <CalendarPageClient params={{ week: w1 }} />
        </NextIntlClientProvider>,
      ),
    );
    expect(miniMonthMounts).toEqual([w0]);

    act(() =>
      view.rerender(
        <NextIntlClientProvider
          locale="zh-CN"
          messages={{ calendar: calendarMessages }}
        >
          <CalendarPageClient params={{ week: w2 }} />
        </NextIntlClientProvider>,
      ),
    );
    expect(miniMonthMounts).toEqual([w0, w2]);
  });
});
