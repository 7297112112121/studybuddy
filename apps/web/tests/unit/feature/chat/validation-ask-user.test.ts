/**
 * chat 域 AskUser 校验与读视图红靶(AXY-67,D-05/D-06):
 * 触发入参 deferredAskUserAnswer 透传、ask-user/interrupt 入参 schema、
 * 消息视图 data-ask-user 部件与 toUiMessages 透传。
 */
import { describe, expect, it } from "vitest";

import { toUiMessages } from "@/feature/chat/domain/chat-messages";
import {
  askUserAnswerRequestSchema,
  chatInterruptRequestSchema,
  chatMessageViewSchema,
  chatTriggerSchema,
} from "@/feature/chat/validation";

const questions = [
  {
    question: "今天先学哪一块?",
    header: "学习内容",
    options: [
      { label: "日历", description: "日程与计划" },
      { label: "题库", description: "刷题与错题" },
    ],
    multi_select: false,
  },
];

const answers = [
  { question: questions[0]!.question, selected: ["日历"], other: null },
];

describe("chatTriggerSchema deferredAskUserAnswer", () => {
  it("S10 透传稍后作答答案并保留原触发派生字段", () => {
    const parsed = chatTriggerSchema.parse({
      agentId: "a-1",
      sessionId: "s-1",
      messages: [
        {
          id: "u-1",
          role: "user",
          parts: [{ type: "text", text: "稍后作答:日历" }],
        },
      ],
      deferredAskUserAnswer: {
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      },
    });
    expect(parsed.text).toBe("稍后作答:日历");
    expect(parsed.deferredAskUserAnswer).toEqual({
      replyId: "reply-1",
      toolCallId: "call-1",
      answers,
    });
  });
});

describe("ask-user 与 interrupt 入参 schema", () => {
  it("S09 askUserAnswerRequestSchema 必填会话与提问身份", () => {
    expect(
      askUserAnswerRequestSchema.safeParse({
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      }).success,
    ).toBe(true);
    expect(
      askUserAnswerRequestSchema.safeParse({
        agentId: "a-1",
        sessionId: "s-1",
        answers,
      }).success,
    ).toBe(false);
  });

  it("S11 chatInterruptRequestSchema 必填 agentId/sessionId", () => {
    expect(
      chatInterruptRequestSchema.safeParse({
        agentId: "a-1",
        sessionId: "s-1",
      }).success,
    ).toBe(true);
    expect(
      chatInterruptRequestSchema.safeParse({ agentId: "a-1" }).success,
    ).toBe(false);
  });
});

describe("消息视图 data-ask-user 部件", () => {
  it("S08 chatMessageViewSchema 接受 data-ask-user 部件", () => {
    const part = {
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "pending",
        questions,
        answers: null,
      },
    };
    expect(
      chatMessageViewSchema.safeParse({
        id: "reply-1",
        role: "assistant",
        parts: [part],
      }).success,
    ).toBe(true);
    const views = toUiMessages([
      { id: "reply-1", role: "assistant", parts: [part] } as never,
    ]);
    expect(views[0]?.parts).toContainEqual(part);
  });
});
