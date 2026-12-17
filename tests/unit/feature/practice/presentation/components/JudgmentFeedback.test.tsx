/**
 * 判定反馈卡单测:三态语义映射(正确→primary、错误→destructive、重试→
 * warning)、正确答案呈现与重试回调;状态不只靠颜色,文字同步断言。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import JudgmentFeedback from "@/feature/practice/presentation/components/JudgmentFeedback";
import practiceMessages from "@/share/locales/zh-CN/practice.json";

afterEach(cleanup);

function renderFeedback(
  kind: "correct" | "wrong" | "retry",
  correctAnswer = "七层",
  onRetry?: () => void,
) {
  return render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ practice: practiceMessages }}
    >
      <JudgmentFeedback
        kind={kind}
        correctAnswer={correctAnswer}
        onRetry={onRetry}
      />
    </NextIntlClientProvider>,
  );
}

describe("JudgmentFeedback 三态", () => {
  it("role=status 与 testid 锚定;correct 态:回答正确 + 正确答案呈现,primary 语义色", () => {
    renderFeedback("correct");
    const card = screen.getByTestId("practice-judgment-feedback");
    expect(card.getAttribute("role")).toBe("status");
    expect(card.textContent).toContain("回答正确");
    expect(card.textContent).toContain("正确答案:七层");
    expect(card.className).toContain("border-primary");
  });

  it("wrong 态:回答错误 + 正确答案呈现,destructive 语义色", () => {
    renderFeedback("wrong", "甲");
    const card = screen.getByTestId("practice-judgment-feedback");
    expect(card.textContent).toContain("回答错误");
    expect(card.textContent).toContain("正确答案:甲");
    expect(card.className).toContain("border-destructive");
    expect(card.className).not.toContain("border-primary");
  });

  it("retry 态:重试提示 + 重试按钮回调;不呈现正确答案", () => {
    const onRetry = vi.fn();
    renderFeedback("retry", "", onRetry);
    const card = screen.getByTestId("practice-judgment-feedback");
    expect(card.textContent).toContain("判定未返回,请重试");
    expect(card.textContent).not.toContain("正确答案:");
    expect(card.className).toContain("border-warning");
    fireEvent.click(screen.getByTestId("practice-retry-button"));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("retry 态无 onRetry → 不渲染重试按钮", () => {
    renderFeedback("retry");
    expect(screen.queryByTestId("practice-retry-button")).toBeNull();
  });
});
