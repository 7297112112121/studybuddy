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
  const onSubmitGrade = vi.fn();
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
        gradingPending={props.gradingPending ?? false}
        onSelect={onSelect}
        onSubmitGrade={onSubmitGrade}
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
    expect(screen.getByTestId("practice-question-card").textContent).toContain(
      "· 选择题",
    );
    expect(screen.getByRole("radio", { name: "四层" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "七层" })).toBeTruthy();
    expect(
      screen
        .getByRole("radiogroup", { name: "选项" })
        .getAttribute("aria-label"),
    ).toBe("选项");
  });

  it("题干含围栏代码块时渲染为 pre 代码块且不露围栏标记", () => {
    renderCard({
      question: {
        id: "q1",
        questionType: "choice",
        stem: [
          "阅读以下 Java 代码，写出输出结果。",
          "",
          "```java",
          'System.out.println("n = " + n);',
          "```",
        ].join("\n"),
        options: ["甲", "乙"],
        answer: "甲",
        keyPoints: null,
        subject: "Java",
        chapter: "第一章",
      },
    });
    const card = screen.getByTestId("practice-question-card");
    const pre = card.querySelector("pre");
    expect(pre?.textContent).toContain("java");
    expect(pre?.textContent).toContain('System.out.println("n = " + n);');
    expect(pre?.className).toContain("overflow-x-auto");
    expect(card.textContent).not.toContain("```");
  });

  it("点选选项 → onSelect 收到选项文本", () => {
    const { onSelect } = renderCard();
    fireEvent.click(screen.getByRole("radio", { name: "七层" }));
    expect(onSelect).toHaveBeenCalledWith("七层");
  });

  it("选中态 aria-checked=true 且主色高亮;未选 false 且非主色", () => {
    renderCard({ selectedAnswer: "七层" });
    const selected = screen.getByRole("radio", { name: "七层" });
    const unselected = screen.getByRole("radio", { name: "四层" });
    expect(selected.getAttribute("aria-checked")).toBe("true");
    expect(unselected.getAttribute("aria-checked")).toBe("false");
    expect(selected.className).toContain("border-primary");
    expect(unselected.className).toContain("border-border");
    expect(unselected.className).not.toContain("border-primary");
  });

  it("已落定(judged)→ 选项禁用且锁定态样式;未锁定为可点样式", () => {
    renderCard({ judged: true, selectedAnswer: "七层" });
    const locked = screen.getByRole("radio", { name: "七层" });
    expect(locked.hasAttribute("disabled")).toBe(true);
    expect(locked.className).toContain("cursor-not-allowed");
    expect(locked.className).toContain("opacity-60");
    expect(locked.className).not.toContain("cursor-pointer");

    cleanup();
    renderCard();
    const editable = screen.getByRole("radio", { name: "七层" });
    expect(editable.className).toContain("cursor-pointer");
    expect(editable.className).not.toContain("cursor-not-allowed");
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
          gradingPending={false}
          onSubmitGrade={vi.fn()}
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

  it("选中态 aria-pressed=true 且主色高亮;未选 false 且非主色", () => {
    renderTrueFalse("对");
    const selected = screen.getByRole("button", { name: "对" });
    const unselected = screen.getByRole("button", { name: "错" });
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    expect(unselected.getAttribute("aria-pressed")).toBe("false");
    expect(selected.className).toContain("border-primary");
    expect(unselected.className).toContain("border-border");
    expect(unselected.className).not.toContain("border-primary");
    expect(selected.className).toContain("cursor-pointer");
  });
});

describe("QuestionCard 简答题变体(AXY-46,蓝本 practice-question-card-subjective)", () => {
  it("渲染题干、简答题标注、作答区与提交批改按钮", () => {
    renderCard({
      question: {
        id: "q2",
        questionType: "short_answer",
        stem: "简述 OSI 分层结构。",
        options: null,
        answer: "七层",
        keyPoints: ["要点A"],
        subject: "计算机网络",
        chapter: "第三章",
      },
    });
    expect(screen.getByText("简述 OSI 分层结构。")).toBeTruthy();
    expect(screen.getByTestId("practice-answer-textarea")).toBeTruthy();
    expect(screen.getByTestId("practice-grade-submit").textContent).toContain(
      "提交批改",
    );
    expect(screen.getByTestId("practice-question-card").textContent).toContain(
      "简答题",
    );
  });

  it("字数提示随作答更新,上限 1000(契约锚 PRACTICE_SUBJECTIVE_ANSWER_MAX)", () => {
    renderCard({
      question: {
        id: "q2",
        questionType: "short_answer",
        stem: "简述。",
        options: null,
        answer: "七层",
        keyPoints: ["要点A"],
        subject: "计算机网络",
        chapter: "第三章",
      },
      selectedAnswer: "七层。",
    });
    expect(screen.getByText("3/1000")).toBeTruthy();
  });

  it("空作答时提交批改禁用,输入后可用;输入经 onSelect 回传", () => {
    const { onSelect } = renderCard({
      question: {
        id: "q2",
        questionType: "short_answer",
        stem: "简述。",
        options: null,
        answer: "七层",
        keyPoints: ["要点A"],
        subject: "计算机网络",
        chapter: "第三章",
      },
    });
    const submit = screen.getByTestId(
      "practice-grade-submit",
    ) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.change(screen.getByTestId("practice-answer-textarea"), {
      target: { value: "OSI 共七层。" },
    });
    expect(onSelect).toHaveBeenCalledWith("OSI 共七层。");
  });

  it("落定锁定:judged 下作答区禁用、提交批改禁用", () => {
    renderCard({
      question: {
        id: "q2",
        questionType: "short_answer",
        stem: "简述。",
        options: null,
        answer: "七层",
        keyPoints: ["要点A"],
        subject: "计算机网络",
        chapter: "第三章",
      },
      selectedAnswer: "OSI 共七层。",
      judged: true,
    });
    const textarea = screen.getByTestId(
      "practice-answer-textarea",
    ) as HTMLTextAreaElement;
    const submit = screen.getByTestId(
      "practice-grade-submit",
    ) as HTMLButtonElement;
    expect(textarea.disabled).toBe(true);
    expect(submit.disabled).toBe(true);
  });

  it("批改等待中:作答区同步锁定(作答保留),提交批改禁点", () => {
    renderCard({
      question: {
        id: "q2",
        questionType: "short_answer",
        stem: "简述。",
        options: null,
        answer: "七层",
        keyPoints: ["要点A"],
        subject: "计算机网络",
        chapter: "第三章",
      },
      selectedAnswer: "OSI 共七层。",
      gradingPending: true,
    });
    const textarea = screen.getByTestId(
      "practice-answer-textarea",
    ) as HTMLTextAreaElement;
    const submit = screen.getByTestId(
      "practice-grade-submit",
    ) as HTMLButtonElement;
    expect(textarea.disabled).toBe(true);
    expect(submit.disabled).toBe(true);
    expect((textarea as HTMLTextAreaElement).value).toBe("OSI 共七层。");
  });
});
