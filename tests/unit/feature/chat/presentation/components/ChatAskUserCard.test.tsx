/**
 * ChatAskUserCard 组件红靶(AXY-67,AC-1/AC-2/AC-6;场景 S02-S04/S09-S11):
 * 待作答渲染(题头/题干/说明/选项/不渲染 preview)、单选其他互斥、多选
 * 并存、漏答拦截提示、已作答只读、待稍后作答提示。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ChatAskUserCard from "@/feature/chat/presentation/components/ChatAskUserCard";
import chatMessages from "@/share/locales/zh-CN/chat.json";
import type { AskUserData, AskUserQuestion } from "@/share/ai/ask-user";

afterEach(cleanup);

const singleQuestion: AskUserQuestion = {
  question: "今天先学哪一块?",
  header: "学习内容",
  context: "选一项即可",
  options: [
    { label: "日历", description: "日程与计划" },
    { label: "题库", description: "刷题与错题", preview: "并排预览不应出现" },
  ],
  multi_select: false,
};

const multiQuestion: AskUserQuestion = {
  question: "想练哪些?",
  header: "练习范围",
  options: [
    { label: "选择题", description: "objective" },
    { label: "简答题", description: "subjective" },
  ],
  multi_select: true,
};

function pendingData(questions: AskUserQuestion[]): AskUserData {
  return {
    toolCallId: "call-1",
    replyId: "reply-1",
    status: "pending",
    questions,
    answers: null,
  };
}

function renderCard(data: AskUserData, onAnswer = vi.fn()) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatAskUserCard
        data={data}
        submitting={false}
        errorMessage={null}
        onAnswer={onAnswer}
      />
    </NextIntlClientProvider>,
  );
  return onAnswer;
}

describe("ChatAskUserCard 待作答", () => {
  it("S02 渲染题头/题干/说明/选项描述与自动其他输入,不渲染 preview", () => {
    renderCard(pendingData([singleQuestion]));
    expect(screen.getByText("学习内容")).toBeTruthy();
    expect(screen.getByText("今天先学哪一块?")).toBeTruthy();
    expect(screen.getByText("选一项即可")).toBeTruthy();
    expect(screen.getByText("日历")).toBeTruthy();
    expect(screen.getByText("日程与计划")).toBeTruthy();
    expect(screen.getByText("题库")).toBeTruthy();
    expect(screen.queryByText("并排预览不应出现")).toBeNull();
    expect(screen.getByPlaceholderText(/其他/)).toBeTruthy();
  });

  it("S03 单选:选中选项后填写其他会清空已选选项,反之亦然;提交传所选标签", () => {
    const onAnswer = renderCard(pendingData([singleQuestion]));
    fireEvent.click(screen.getByText("日历"));
    const otherInput = screen.getByPlaceholderText(/其他/);
    fireEvent.change(otherInput, { target: { value: "复习错题" } });
    expect(
      (screen.getByRole("radio", { name: /日历/ }) as HTMLInputElement).checked,
    ).toBe(false);
    fireEvent.click(screen.getByText("题库"));
    expect((otherInput as HTMLTextAreaElement).value).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "提交答案" }));
    expect(onAnswer).toHaveBeenCalledWith({
      replyId: "reply-1",
      toolCallId: "call-1",
      answers: [
        {
          question: "今天先学哪一块?",
          selected: ["题库"],
          other: null,
        },
      ],
    });
  });

  it("S02 漏答点击提交被拦截并显示提示,不调用 onAnswer", () => {
    const onAnswer = renderCard(pendingData([singleQuestion, multiQuestion]));
    fireEvent.click(screen.getByRole("button", { name: "提交答案" }));
    expect(screen.getByText("请完成所有题目再提交")).toBeTruthy();
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it("S03 多选允许同时勾选多项并保留其他自由输入", () => {
    const onAnswer = renderCard(pendingData([multiQuestion]));
    fireEvent.click(screen.getByText("选择题"));
    fireEvent.click(screen.getByText("简答题"));
    fireEvent.change(screen.getByPlaceholderText(/其他/), {
      target: { value: "再加错题" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交答案" }));
    expect(onAnswer).toHaveBeenCalledWith({
      replyId: "reply-1",
      toolCallId: "call-1",
      answers: [
        {
          question: "想练哪些?",
          selected: ["选择题", "简答题"],
          other: "再加错题",
        },
      ],
    });
  });

  it("S03 单选仅填写其他并提交,selected 为空 other 为文本", () => {
    const onAnswer = renderCard(pendingData([singleQuestion]));
    fireEvent.change(screen.getByPlaceholderText(/其他/), {
      target: { value: "复习错题" },
    });
    fireEvent.click(screen.getByRole("button", { name: "提交答案" }));
    expect(onAnswer).toHaveBeenCalledWith({
      replyId: "reply-1",
      toolCallId: "call-1",
      answers: [
        {
          question: "今天先学哪一块?",
          selected: [],
          other: "复习错题",
        },
      ],
    });
  });
});

describe("ChatAskUserCard 已作答与待稍后作答", () => {
  it("S09 已作答展示所选答案且不提供提交按钮", () => {
    renderCard({
      toolCallId: "call-1",
      replyId: "reply-1",
      status: "answered",
      questions: [singleQuestion],
      answers: [
        {
          question: "今天先学哪一块?",
          selected: ["日历"],
          other: null,
        },
      ],
    });
    expect(screen.getByText("已作答")).toBeTruthy();
    expect(screen.getByText("日历")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "提交答案" })).toBeNull();
  });

  it("S10 待稍后作答提示可稍后再答且仍可提交答案", () => {
    renderCard({
      toolCallId: "call-1",
      replyId: "reply-1",
      status: "deferred",
      questions: [singleQuestion],
      answers: null,
    });
    expect(screen.getByText(/稍后/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "提交答案" })).toBeTruthy();
  });
});
