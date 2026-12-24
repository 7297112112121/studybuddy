/**
 * 今日安排卡片内容测试(TodayScheduleCard.tsx):条目标题与当天段文案、
 * 空态入口指向日程安排、失败态重试回调(AC-2/BR-05/EF-03)。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import TodayScheduleCard from "@/feature/workbench/presentation/components/TodayScheduleCard";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";

afterEach(cleanup);

function renderCard(
  overrides?: Partial<Parameters<typeof TodayScheduleCard>[0]>,
) {
  const props = {
    status: "ready" as const,
    today: "2026-12-14",
    entries: [],
    onRetry: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages }}
    >
      <TodayScheduleCard {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("TodayScheduleCard 今日安排卡片内容", () => {
  it("有当天带时间条目:呈现标题与当天段文案,无删除/编辑操作", () => {
    renderCard({
      entries: [
        {
          id: "e1",
          date: "2026-12-14",
          title: "算法复习",
          content: null,
          startTime: "2026-12-14T09:00",
          endTime: "2026-12-14T10:00",
        },
      ],
    });

    expect(screen.getByText("算法复习")).toBeDefined();
    expect(screen.getByText("09:00–10:00")).toBeDefined();
    expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
  });

  it("无当天条目:空态文案与前往日程安排入口", () => {
    renderCard({ entries: [] });

    expect(screen.getByText("今天还没有安排")).toBeDefined();
    const link = screen.getByRole("link", { name: "前往日程安排" });
    expect(link.getAttribute("href")).toBe("/calendar");
  });

  it("读取失败:失败文案与重试按钮触发回调", () => {
    const props = renderCard({ status: "error" });

    expect(screen.getByText("读取失败,请重试")).toBeDefined();
    screen.getByRole("button", { name: "重试" }).click();
    expect(props.onRetry).toHaveBeenCalledOnce();
  });
});
