/**
 * TodayPanel 组件测试。
 *
 * 覆盖:标题逐字「11月17日 · 今天」、条目全量渲染(今日过滤派生在域
 * selector selectTodaysSchedule)、空态文案、编辑回调带条目、删除确认层
 * 无额外输入且取消/确认分支(EntryRow 复用面,承接原 DayPanel 测试的
 * 删除确认覆盖)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import TodayPanel from "@/feature/calendar/presentation/components/TodayPanel";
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

function renderPanel(
  entries: CalendarEntryView[] = [],
): ReturnType<typeof render> {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <TodayPanel today={today} entries={entries} />
    </NextIntlClientProvider>,
  );
}

describe("TodayPanel", () => {
  it("① 空态:标题「11月17日 · 今天」+「这天还没有安排」", () => {
    renderPanel();
    expect(screen.getByText("11月17日 · 今天")).toBeTruthy();
    expect(screen.getByText("这天还没有安排")).toBeTruthy();
  });

  it("② 条目全量渲染:传入条目(屏状态机已按今天过滤)逐行在场", () => {
    renderPanel([
      entry("e1", "2026-11-16", "周内其他日的安排", "09:00", "10:00"),
      entry("e2", today, "高数复习", "14:00", "15:30"),
    ]);
    expect(screen.getByText("高数复习")).toBeTruthy();
    expect(screen.getByText("周内其他日的安排")).toBeTruthy();
  });

  it("③ 行内无「编辑」按钮且行主体不可点(AXY-34 AC-6:今日卡行内仅删除,编辑仅色块)", () => {
    renderPanel([entry("e2", today, "高数复习", "14:00", "15:30")]);

    expect(screen.queryByRole("button", { name: "编辑" })).toBeNull();
    expect(screen.queryByRole("button", { name: "高数复习" })).toBeNull();
  });

  it("④ 删除确认层:层内无输入控件;「取消」后条目仍在且 deleteEntry 未被调", async () => {
    renderPanel([entry("e1", today, "高数复习", "14:00", "15:30")]);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.querySelectorAll("input")).toHaveLength(0); // D-08：确认层无额外输入
    expect(screen.getByText("确定删除这条安排吗？")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    await waitFor(() => expect(screen.getByText("高数复习")).toBeTruthy());
    expect(deleteEntryMock).not.toHaveBeenCalled();
  });

  it("⑤ 确认分支:删除确认后 deleteEntry 以 entry.id 被调", async () => {
    deleteEntryMock.mockResolvedValue({ ok: true });
    renderPanel([entry("e1", today, "高数复习", "14:00", "15:30")]);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = await screen.findByRole("alertdialog");
    // 确认按钮与行内「删除」触发器同名，取 dialog 内的
    fireEvent.click(
      [...dialog.querySelectorAll("button")].find(
        (b) => b.textContent === "删除",
      )!,
    );
    await waitFor(() => expect(deleteEntryMock).toHaveBeenCalledWith("e1"));
  });
});
