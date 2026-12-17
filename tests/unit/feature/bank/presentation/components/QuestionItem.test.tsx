/**
 * 题目条目组件交互测试(题型标记/详情展开/清除两段式):intl 以 zh-CN
 * bank 命名空间包装,组件无相邻层依赖(数据纯 props 进、动作纯回调出),
 * 清除语义经回调断言;删除真值与读域刷新归接口轨与 e2e 承接。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import QuestionItem from "@/feature/bank/presentation/components/QuestionItem";
import bankMessages from "@/share/locales/zh-CN/bank.json";
import type { BankQuestionView } from "@/feature/bank/validation";

afterEach(cleanup);

function renderQuestion(
  question: BankQuestionView,
  onRemove: (questionId: string) => void,
) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ bank: bankMessages }}>
      <ul>
        <QuestionItem question={question} onRemove={onRemove} />
      </ul>
    </NextIntlClientProvider>,
  );
}

/** 造数:选择题(带选项、无要点)。 */
function choiceQuestion(): BankQuestionView {
  return {
    id: "q-1",
    questionType: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "五层", "六层", "七层"],
    answer: "七层",
    keyPoints: null,
    subject: "计算机网络",
    chapter: "第三章",
  };
}

/** 造数:简答题(带要点)。 */
function shortAnswerQuestion(): BankQuestionView {
  return {
    id: "q-2",
    questionType: "short_answer",
    stem: "简述 TCP 三次握手的过程。",
    options: null,
    answer: "SYN → SYN+ACK → ACK",
    keyPoints: ["SYN", "SYN+ACK", "ACK"],
    subject: "计算机网络",
    chapter: "第三章",
  };
}

describe("QuestionItem 基础呈现", () => {
  it("题干与题型标记呈现,详情默认收起", () => {
    renderQuestion(choiceQuestion(), vi.fn());
    expect(screen.getByTestId("bank-question-item")).toBeInTheDocument();
    expect(screen.getByTestId("bank-question-type")).toHaveTextContent("选择");
    expect(screen.getByText("OSI 参考模型共分为几层?")).toBeInTheDocument();
    expect(
      screen.queryByTestId("bank-question-details"),
    ).not.toBeInTheDocument();
  });

  it("题型标记随题型词汇映射(简答)", () => {
    renderQuestion(shortAnswerQuestion(), vi.fn());
    expect(screen.getByTestId("bank-question-type")).toHaveTextContent("简答");
  });
});

describe("QuestionItem 详情展开", () => {
  it("点击展开:选项清单、答案与题型适配段呈现(无要点不渲染要点段)", () => {
    renderQuestion(choiceQuestion(), vi.fn());

    fireEvent.click(screen.getByTestId("bank-question-expand"));

    const details = screen.getByTestId("bank-question-details");
    expect(details).toBeInTheDocument();
    expect(screen.getByText("选项")).toBeInTheDocument();
    expect(screen.getByText("四层")).toBeInTheDocument();
    // 答案与选项同文「七层」双现(选项清单 + 答案行)
    expect(screen.getAllByText("七层")).toHaveLength(2);
    expect(screen.getByText("答案:")).toBeInTheDocument();
    expect(screen.queryByText("答案要点")).not.toBeInTheDocument();
  });

  it("再次点击收起:详情消失", () => {
    renderQuestion(choiceQuestion(), vi.fn());

    fireEvent.click(screen.getByTestId("bank-question-expand"));
    fireEvent.click(screen.getByTestId("bank-question-expand"));

    expect(
      screen.queryByTestId("bank-question-details"),
    ).not.toBeInTheDocument();
  });

  it("简答题展开:要点清单呈现", () => {
    renderQuestion(shortAnswerQuestion(), vi.fn());

    fireEvent.click(screen.getByTestId("bank-question-expand"));

    expect(screen.getByText("答案要点")).toBeInTheDocument();
    expect(screen.getByText("SYN+ACK")).toBeInTheDocument();
    expect(screen.queryByText("选项")).not.toBeInTheDocument();
  });
});

describe("QuestionItem 清除两段式", () => {
  it("点击清除:确认层呈现,未确认不回调", () => {
    const onRemove = vi.fn();
    renderQuestion(choiceQuestion(), onRemove);

    fireEvent.click(screen.getByTestId("bank-question-delete"));

    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(screen.getByText("确认清除这道题?")).toBeInTheDocument();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("取消分支:确认层关闭,清除回调不发生", () => {
    const onRemove = vi.fn();
    renderQuestion(choiceQuestion(), onRemove);

    fireEvent.click(screen.getByTestId("bank-question-delete"));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it("确认分支:携带本题 id 回调清除", () => {
    const onRemove = vi.fn();
    renderQuestion(choiceQuestion(), onRemove);

    fireEvent.click(screen.getByTestId("bank-question-delete"));
    fireEvent.click(screen.getByTestId("bank-question-confirm-delete"));

    expect(onRemove).toHaveBeenCalledWith("q-1");
  });
});
