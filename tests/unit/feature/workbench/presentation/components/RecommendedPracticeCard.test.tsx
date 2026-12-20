/**
 * 推荐练习卡片内容测试(RecommendedPracticeCard.tsx):推荐科目与章节展示、
 * 开始练习入口指向对应练习页、空态入口指向题库、失败态重试回调
 * (AC-4/BR-07/BR-08/EF-03)。
 */
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";

import RecommendedPracticeCard from "@/feature/workbench/presentation/components/RecommendedPracticeCard";
import workbenchMessages from "@/share/locales/zh-CN/workbench.json";

afterEach(cleanup);

function renderCard(
  overrides?: Partial<Parameters<typeof RecommendedPracticeCard>[0]>,
) {
  const props = {
    status: "ready" as const,
    recommendation: { subject: "计算机网络", chapter: "第三章" },
    onRetry: vi.fn(),
    ...overrides,
  };
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ workbench: workbenchMessages }}
    >
      <RecommendedPracticeCard {...props} />
    </NextIntlClientProvider>,
  );
  return props;
}

describe("RecommendedPracticeCard 推荐练习卡片内容", () => {
  it("有推荐:呈现科目与章节,开始练习入口落到对应练习页", () => {
    renderCard();

    expect(screen.getByText(/计算机网络/)).toBeDefined();
    expect(screen.getByText(/第三章/)).toBeDefined();
    const link = screen.getByRole("link", { name: "开始练习" });
    expect(link.getAttribute("href")).toBe(
      `/practice?subject=${encodeURIComponent("计算机网络")}&chapter=${encodeURIComponent("第三章")}`,
    );
  });

  it("题库为空:空态文案与前往题库生成题目入口", () => {
    renderCard({ recommendation: null });

    expect(screen.getByText("题库还没有题目")).toBeDefined();
    const link = screen.getByRole("link", { name: "前往题库生成题目" });
    expect(link.getAttribute("href")).toBe("/bank");
  });

  it("读取失败:失败文案与重试按钮触发回调", () => {
    const props = renderCard({ status: "error" });

    expect(screen.getByText("读取失败,请重试")).toBeDefined();
    screen.getByRole("button", { name: "重试" }).click();
    expect(props.onRetry).toHaveBeenCalledOnce();
  });
});
