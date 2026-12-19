/**
 * WeekView 组件测试(AXY-23 tasks.md Task 8「失败测试」行)。
 *
 * 覆盖:整周无条目 E-04 逐字、无时间条目不进周视图(归右栏未安排卡)、
 * 色块文字与时段可读、实时线可见性(Review Focus 5)、槽位 aria-label
 * (createAt 插值)。编辑卡开合在页面级,本层 props 透传。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import WeekView from "@/feature/calendar/presentation/components/WeekView";
import { buildWeekDays } from "@/feature/calendar/domain/week";
import calendarMessages from "@/share/locales/zh-CN/calendar.json";
import type { CalendarEntryView } from "@/feature/calendar/validation";

afterEach(cleanup);

const days = buildWeekDays("2026-11-16", "2026-11-18");
const daysAway = buildWeekDays("2026-11-16", "2026-11-30");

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

function renderView(
  entries: CalendarEntryView[],
  weekDays = days,
  loadFailed = false,
  onRetry: () => void = vi.fn(),
): ReturnType<typeof render> {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ calendar: calendarMessages }}
    >
      <WeekView
        days={weekDays}
        entries={entries}
        loadFailed={loadFailed}
        onRetry={onRetry}
        onCreate={vi.fn()}
        onEdit={vi.fn()}
      />
    </NextIntlClientProvider>,
  );
}

describe("WeekView(AXY-23 Task 8)", () => {
  it("整周无条目 → E-04 逐字「这周还没有安排」", () => {
    renderView([]);
    expect(screen.getByText("这周还没有安排")).toBeTruthy();
  });

  it("导航读域失败:失败文案与重试钮替代整周空态,点重试回调 onRetry", () => {
    const onRetry = vi.fn();
    renderView([], days, true, onRetry);

    expect(screen.getByRole("alert").textContent).toContain("加载失败,请重试");
    expect(screen.queryByText("这周还没有安排")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("无时间条目不渲染于周视图(归右栏未安排卡),时间网格无对应色块", () => {
    renderView([entry("e1", "2026-11-18", "交英语作业", null, null)]);

    expect(screen.queryByText("交英语作业")).toBeNull();
    expect(screen.queryByTestId("week-block-e1-2026-11-18")).toBeNull();
    expect(screen.queryByText("这周还没有安排")).toBeNull();
  });

  it("带时间条目渲染为色块,文字与时段可读(14:00–15:30)", () => {
    renderView([entry("e2", "2026-11-18", "高数复习", "14:00", "15:30")]);

    const block = screen.getByTestId("week-block-e2-2026-11-18");
    expect(block.textContent).toContain("高数复习");
    expect(block.textContent).toContain("14:00");
    expect(screen.queryByText("这周还没有安排")).toBeNull();
  });

  it("时间点条目渲染为 30 分钟高短色块(D-12)", () => {
    renderView([entry("e3", "2026-11-17", "晨读", "07:00", null)]);

    const block = screen.getByTestId("week-block-e3-2026-11-17");
    expect(block.style.height).toBe("60px"); // 30 分钟 × 2px/分
    expect(block.textContent).toContain("07:00");
  });

  it("跨日条目按覆盖日期逐列切分:开始日/中间日/结束日各有色块(AXY-52 BR-07)", () => {
    renderView([
      entry(
        "cross",
        "2026-11-17",
        "跨日复习",
        "2026-11-17T09:00",
        "2026-11-19T18:00",
      ),
    ]);

    const first = screen.getByTestId("week-block-cross-2026-11-17");
    const middle = screen.getByTestId("week-block-cross-2026-11-18");
    const last = screen.getByTestId("week-block-cross-2026-11-19");
    expect(first.textContent).toContain("09:00–24:00");
    expect(middle.textContent).toContain("全天");
    expect(last.textContent).toContain("00:00–18:00");
  });

  it("实时线可见性:days 含 today → 渲染;不含 → 不渲染(Review Focus 5)", () => {
    const { unmount } = renderView([], days);
    expect(screen.getByTestId("now-line")).toBeTruthy();
    unmount();

    renderView([], daysAway);
    expect(screen.queryByTestId("now-line")).toBeNull();
  });

  it("实时线左端显示当前实时时间;整点时不重复显示(由高亮刻度承担)", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 10, 18, 11, 28, 0));
      renderView([], days);
      expect(screen.getByTestId("now-line-time").textContent).toBe("11:28");
      cleanup();

      vi.setSystemTime(new Date(2026, 10, 18, 11, 0, 0));
      renderView([], days);
      expect(screen.queryByTestId("now-line-time")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("实时线分段:今天列段亮红加粗,其余列段淡红暗淡", () => {
    renderView([], days); // today 2026-11-18 → 第 3 列(index 2)
    // 底衬线由容器自身承担:h-px 保证实际包围盒非零(E2E toBeVisible 依赖)
    const line = screen.getByTestId("now-line");
    expect(line.classList.contains("h-px")).toBe(true);
    expect(line.classList.contains("bg-destructive/40")).toBe(true);
    const bright = screen.getByTestId("now-line-today");
    expect(bright.classList.contains("bg-destructive")).toBe(true);
    expect(Number.parseFloat(bright.style.left)).toBeCloseTo((2 * 100) / 7, 2);
    expect(Number.parseFloat(bright.style.width)).toBeCloseTo(100 / 7, 2);
    // 高亮段左端实心圆点锚点(如图样式)
    const dot = screen.getByTestId("now-line-dot");
    expect(dot.classList.contains("bg-destructive")).toBe(true);
    expect(dot.classList.contains("rounded-full")).toBe(true);
  });

  it("实时线到达整点 → 时间轴该小时标签高亮(destructive);非整点不高亮", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2026, 10, 18, 11, 0, 0));
      renderView([], days);
      expect(
        screen
          .getByTestId("week-hour-11")
          .classList.contains("text-destructive"),
      ).toBe(true);
      cleanup();

      vi.setSystemTime(new Date(2026, 10, 18, 11, 1, 0));
      renderView([], days);
      expect(
        screen
          .getByTestId("week-hour-11")
          .classList.contains("text-destructive"),
      ).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("槽位按钮 aria-label:createAt 插值『周三 14:30 新建条目』", () => {
    renderView([]);
    expect(
      screen.getByRole("button", { name: "周三 14:30 新建条目" }),
    ).toBeTruthy();
  });
});
