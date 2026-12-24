/**
 * 题目导航列表单测:已答/跳过/未答三态标注(状态不只靠颜色)、当前题
 * 高亮与点击跳转回调;已答优先于跳过呈现。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import QuestionNav from "@/feature/practice/presentation/components/QuestionNav";
import practiceMessages from "@/share/locales/zh-CN/practice.json";
import type { BankQuestionView } from "@/feature/bank/validation";

afterEach(cleanup);

function question(id: string): BankQuestionView {
  return {
    id,
    questionType: "choice",
    stem: `题目${id}`,
    options: ["甲", "乙"],
    answer: "甲",
    keyPoints: null,
    subject: "计算机网络",
    chapter: "第三章",
  };
}

function renderNav(
  answered: Map<string, "correct" | "wrong">,
  skipped: ReadonlySet<string>,
  currentIndex: number | null,
) {
  const onJump = vi.fn();
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ practice: practiceMessages }}
    >
      <QuestionNav
        questions={[question("q1"), question("q2"), question("q3")]}
        answered={answered}
        skipped={skipped}
        currentIndex={currentIndex}
        onJump={onJump}
      />
    </NextIntlClientProvider>,
  );
  return { onJump };
}

describe("QuestionNav 三态导航", () => {
  it("已答/已跳/未答三态文字标注;已答优先于跳过", () => {
    const {} = renderNav(
      new Map([["q1", "correct"]]),
      new Set(["q1", "q2"]),
      2,
    );
    const items = screen
      .getAllByRole("button")
      .filter((b) => b.textContent?.includes(". 题目"));
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toContain("已答");
    expect(items[1]!.textContent).toContain("已跳");
    expect(items[2]!.textContent).toContain("未答");
  });

  it("wrong 判定同样呈现已答(结果不影响状态标注)", () => {
    renderNav(new Map([["q1", "wrong"]]), new Set(), 0);
    expect(
      screen
        .getAllByRole("button")
        .find((b) => b.textContent?.includes("题目q1"))!.textContent,
    ).toContain("已答");
  });

  it("当前题高亮(accent/primary),非当前题不高亮", () => {
    renderNav(new Map(), new Set(), 1);
    const items = screen
      .getAllByRole("button")
      .filter((b) => b.textContent?.includes(". 题目"));
    expect(items[1]!.className).toContain("border-primary");
    expect(items[0]!.className).not.toContain("border-primary");
    expect(items[2]!.className).not.toContain("border-primary");
  });

  it("点击条目 → onJump 收到对应索引", () => {
    const { onJump } = renderNav(new Map(), new Set(), 0);
    fireEvent.click(
      screen
        .getAllByRole("button")
        .find((b) => b.textContent?.includes("题目q3"))!,
    );
    expect(onJump).toHaveBeenCalledWith(2);
  });

  it("长题干单行省略且状态标签不被挤压，列表容器可纵向滚动", () => {
    render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ practice: practiceMessages }}
      >
        <QuestionNav
          questions={[{ ...question("q1"), stem: "很长的题干内容".repeat(20) }]}
          answered={new Map()}
          skipped={new Set()}
          currentIndex={0}
          onJump={vi.fn()}
        />
      </NextIntlClientProvider>,
    );
    const nav = screen.getByTestId("practice-question-nav");
    expect(nav.className).toContain("overflow-y-auto");
    const item = screen.getByRole("button");
    expect(item.className).toContain("h-9");
    const spans = item.querySelectorAll("span");
    expect(spans[0]!.className).toContain("min-w-0");
    expect(spans[0]!.className).toContain("truncate");
    expect(spans[1]!.className).toContain("shrink-0");
  });
});
