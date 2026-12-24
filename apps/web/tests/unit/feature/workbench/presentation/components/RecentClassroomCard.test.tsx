/**
 * 最近课堂卡片内容测试(RecentClassroomCard.tsx):上次打开代码名称与语言、
 * 空态入口指向我的课堂、失败态重试回调(AC-3/BR-06/EF-03)。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import RecentClassroomCard from "@/feature/workbench/presentation/components/RecentClassroomCard";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";

afterEach(cleanup);

function renderCard(
  overrides?: Partial<Parameters<typeof RecentClassroomCard>[0]>,
) {
  const props = {
    status: "ready" as const,
    codeName: "链表反转",
    language: "javascript" as const,
    onRetry: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages }}
    >
      <RecentClassroomCard {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("RecentClassroomCard 最近课堂卡片内容", () => {
  it("有上次打开代码:呈现代码名称与语言显示名", () => {
    renderCard();

    expect(screen.getByText("链表反转")).toBeDefined();
    expect(screen.getByText("JavaScript")).toBeDefined();
  });

  it("名下无代码:空态文案与前往我的课堂入口", () => {
    renderCard({ codeName: null, language: null });

    expect(screen.getByText("还没有课堂代码")).toBeDefined();
    const link = screen.getByRole("link", { name: "前往我的课堂" });
    expect(link.getAttribute("href")).toBe("/classroom");
  });

  it("读取失败:失败文案与重试按钮触发回调", () => {
    const props = renderCard({ status: "error" });

    expect(screen.getByText("读取失败,请重试")).toBeDefined();
    screen.getByRole("button", { name: "重试" }).click();
    expect(props.onRetry).toHaveBeenCalledOnce();
  });
});
