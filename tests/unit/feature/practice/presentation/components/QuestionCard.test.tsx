/**
 * 单题作答卡组件测试:选择题/判断题变体渲染、选中回调、锁定态;
 * 呈现基线用例(蓝本已审,随骨架落盘即绿);接线编排归 store 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import QuestionCard from "@/feature/practice/presentation/components/QuestionCard";
import practiceMessages from "@/share/locales/zh-CN/practice.json";
import type { BankQuestionView } from "@/feature/bank/validation";

afterEach(cleanup);

function renderCard(props: Partial<Parameters<typeof QuestionCard>[0]> = {}) {
  const question: BankQuestionView = {
    id: "q1",
    questionType: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "七层"],
    answer: "七层",
    keyPoints: null,
    subject: "计算机网络",
    chapter: "第三章",
    ...(props.question ?? {}),
  };
  const onSelect = vi.fn();
  render(
    <NextIntlClientProvider
      locale="zh-CN"
      messages={{ practice: practiceMessages }}
    >
      <QuestionCard
        question={question}
        index={0}
        total={2}
        selectedAnswer={props.selectedAnswer ?? null}
        judged={props.judged ?? false}
        onSelect={onSelect}
      />
    </NextIntlClientProvider>,
  );
  return { onSelect, question };
}

describe("QuestionCard 选择题变体", () => {
  it("切换入场动效:250ms ease-out 右滑淡入,reduced-motion 降级直切", () => {
    renderCard();
    const card = screen.getByTestId("practice-question-card");
    expect(card.className).toContain("animate-in");
    expect(card.className).toContain("slide-in-from-right-3");
    expect(card.className).toContain("duration-250");
    expect(card.className).toContain("motion-reduce:animate-none");
  });

  it("渲染题干、题型标注与全部选项", () => {
    renderCard();
    expect(screen.getByText("OSI 参考模型共分为几层?")).toBeTruthy();
    expect(screen.getByText(/第 1\/2 题/)).toBeTruthy();
    expect(screen.getByRole("radio", { name: "四层" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "七层" })).toBeTruthy();
  });

  it("点选选项 → onSelect 收到选项文本", () => {
    const { onSelect } = renderCard();
    fireEvent.click(screen.getByRole("radio", { name: "七层" }));
    expect(onSelect).toHaveBeenCalledWith("七层");
  });

  it("选中态 aria-checked=true;未选 false", () => {
    renderCard({ selectedAnswer: "七层" });
    expect(
      screen.getByRole("radio", { name: "七层" }).getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen.getByRole("radio", { name: "四层" }).getAttribute("aria-checked"),
    ).toBe("false");
  });

  it("已落定(judged)→ 选项禁用", () => {
    renderCard({ judged: true });
    expect(
      screen.getByRole("radio", { name: "七层" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});

describe("QuestionCard 判断题变体", () => {
  function renderTrueFalse(
    selectedAnswer: string | null = null,
    judged = false,
  ) {
    const onSelect = vi.fn();
    render(
      <NextIntlClientProvider
        locale="zh-CN"
        messages={{ practice: practiceMessages }}
      >
        <QuestionCard
          question={{
            id: "q2",
            questionType: "true_false",
            stem: "UDP 是面向连接的传输层协议。",
            options: null,
            answer: "错",
            keyPoints: null,
            subject: "计算机网络",
            chapter: "第三章",
          }}
          index={1}
          total={2}
          selectedAnswer={selectedAnswer}
          judged={judged}
          onSelect={onSelect}
        />
      </NextIntlClientProvider>,
    );
    return { onSelect };
  }

  it("渲染对/错两钮且不带选项列表", () => {
    renderTrueFalse();
    expect(screen.getByRole("button", { name: "对" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "错" })).toBeTruthy();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it("点选「错」→ onSelect 收到「错」;已落定则禁用", () => {
    const { onSelect } = renderTrueFalse();
    fireEvent.click(screen.getByRole("button", { name: "错" }));
    expect(onSelect).toHaveBeenCalledWith("错");

    cleanup();
    renderTrueFalse(null, true);
    expect(
      screen.getByRole("button", { name: "对" }).hasAttribute("disabled"),
    ).toBe(true);
  });
});
