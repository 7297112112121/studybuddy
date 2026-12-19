/**
 * AgendaSideCard 组件测试。
 *
 * 覆盖:默认今日视图、切换器两视图互斥(今日安排/本周未安排)、
 * 读域失败文案仅在未安排视图呈现(重试入口在周视图主区)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import AgendaSideCard from "@/feature/calendar/presentation/components/AgendaSideCard";
import calendarMessages from "@/share/locales/zh-CN/calendar.json";
import type { CalendarEntryView } from "@/feature/calendar/validation";

const deleteEntryMock = vi.hoisted(() => vi.fn());
const resyncMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/feature/calendar/presentation/store", () => ({
  useCalendarStore: {
    getState: () => ({
      createEntry: vi.fn(),
      updateEntry: vi.fn(),
      deleteEntry: deleteEntryMock,
      resync: resyncMock,
    }),
  },
}));

afterEach(cleanup);

beforeEach(() => {
  vi.clearAllMocks();
});

function entry(
  id: string,
  date: string,
  title: string,
  startTime: string | null,
  endTime: string | null,
): CalendarEntryView {
  const withDate = (value: string | null): string | null =>
    value === null || value.includes("T") ? value : `${date}T${value}`;
  return {
    id,
    date,
    title,
    content: null,
    startTime: withDate(startTime),
    endTime: withDate(endTime),
  };
}

const today = "2026-11-17";

function renderCard(
  options: {
    todayEntries?: CalendarEntryView[];
    unscheduledEntries?: CalendarEntryView[];
    loadFailed?: boolean;
  } = {},
): ReturnType<typeof render> {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <AgendaSideCard
        today={today}
        todayEntries={options.todayEntries ?? []}
        unscheduledEntries={options.unscheduledEntries ?? []}
        loadFailed={options.loadFailed ?? false}
        onRowEdit={vi.fn()}
      />
    </NextIntlClientProvider>,
  );
}

describe("AgendaSideCard", () => {
  it("① 默认今日视图:切换器双标签在场,呈现今日内容,未安排内容不在场", () => {
    renderCard({
      todayEntries: [entry("e1", today, "高数复习", "10:00", "11:00")],
    });

    expect(screen.getByText("今日安排")).toBeTruthy();
    expect(screen.getByText("本周未安排")).toBeTruthy();
    expect(screen.getByText("11月17日 · 今天")).toBeTruthy();
    expect(screen.getByText("高数复习")).toBeTruthy();
    expect(screen.queryByText("本周没有未安排时间的事项")).toBeNull();
  });

  it("② 切换互斥:点「本周未安排」呈未安排内容体,点回「今日安排」还原", () => {
    renderCard();

    expect(screen.getByText("这天还没有安排")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "本周未安排" }));
    expect(screen.getByText("本周没有未安排时间的事项")).toBeTruthy();
    expect(screen.queryByText("这天还没有安排")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "今日安排" }));
    expect(screen.getByText("这天还没有安排")).toBeTruthy();
  });

  it("③ 失败文案仅在未安排视图呈现,今日视图不设 alert(重试入口在周视图)", () => {
    renderCard({ loadFailed: true });

    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "本周未安排" }));
    expect(screen.getByRole("alert").textContent).toContain("加载失败,请重试");
  });
});
