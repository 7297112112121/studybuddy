/**
 * ChatThread AskUser 编排测试(useChat/transport/请求桩;AXY-67 D-03/D-04/
 * D-05):活跃答案走 ask-user 端点且不新增 user 气泡、pending 卡片发送新
 * 消息前中断(失败保留卡片提示)、成功后本地置 deferred、待稍后作答走
 * 普通触发并本地置 answered、transport 按答案体切换端点。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ChatThread from "@/feature/chat/presentation/components/ChatThread";
import chatMessages from "@/share/locales/zh-CN/chat.json";
import type { AskUserData } from "@/share/ai/ask-user";

type TestMessage = {
  id: string;
  role: string;
  parts: Array<Record<string, unknown>>;
};

const chatState = vi.hoisted(() => ({
  messages: [] as TestMessage[],
  sendMessage: vi.fn(),
  setMessages: vi.fn(),
  status: "ready",
  error: null as unknown,
  regenerate: vi.fn(),
}));

const chatApi = vi.hoisted(() => ({
  fetchChatMessages: vi.fn(),
  fetchChatInterrupt: vi.fn(),
}));

const transportMock = vi.hoisted(() => ({
  options: null as Record<string, unknown> | null,
}));

const classroomStoreMock = vi.hoisted(() => ({
  getState: vi.fn(() => ({
    flushForAiRound: vi.fn().mockResolvedValue(undefined),
    onClassroomChanged: vi.fn(),
  })),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => chatState,
}));

vi.mock("ai", () => ({
  DefaultChatTransport: class {
    constructor(options: Record<string, unknown>) {
      transportMock.options = options;
    }
  },
}));

vi.mock("@/feature/chat/requests", () => ({
  fetchChatMessages: chatApi.fetchChatMessages,
  fetchChatInterrupt: chatApi.fetchChatInterrupt,
}));

vi.mock("@/feature/classroom/presentation/store", () => ({
  useClassroomStore: classroomStoreMock,
}));

const handleApiFailure = vi.hoisted(() =>
  vi.fn(async (_result: unknown, handlers: { onFailure: () => void }) => {
    handlers.onFailure();
  }),
);

vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: () => handleApiFailure,
}));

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
  { question: "今天先学哪一块?", selected: ["日历"], other: null },
];

function askUserData(status: AskUserData["status"]): AskUserData {
  return {
    toolCallId: "call-1",
    replyId: "reply-1",
    status,
    questions,
    answers: status === "answered" ? answers : null,
  };
}

function historyWith(data: AskUserData) {
  return {
    messages: [
      {
        id: "reply-1",
        role: "assistant",
        parts: [{ type: "data-ask-user", id: data.toolCallId, data }],
      },
    ],
    usage: { usedTokens: 0 },
    contextLimit: null,
  };
}

beforeEach(() => {
  chatState.messages = [];
  chatState.status = "ready";
  chatState.error = null;
  chatState.sendMessage.mockReset().mockResolvedValue(undefined);
  chatState.setMessages.mockReset().mockImplementation((updater) => {
    chatState.messages =
      typeof updater === "function" ? updater(chatState.messages) : updater;
  });
  chatState.regenerate.mockReset();
  chatApi.fetchChatMessages.mockReset();
  chatApi.fetchChatInterrupt.mockReset();
  transportMock.options = null;
});

afterEach(cleanup);

function renderThread() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

describe("ChatThread AskUser 编排", () => {
  it("S09 活跃卡片提交走 ask-user 请求体且不新增用户消息", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: historyWith(askUserData("pending")),
    });
    renderThread();

    expect(await screen.findByText("今天先学哪一块?")).toBeDefined();
    fireEvent.click(screen.getByText("日历"));
    fireEvent.click(screen.getByRole("button", { name: "提交答案" }));

    await waitFor(() =>
      expect(chatState.sendMessage).toHaveBeenCalledWith(undefined, {
        body: {
          agentId: "agt-1",
          sessionId: "s-1",
          askUserAnswer: {
            replyId: "reply-1",
            toolCallId: "call-1",
            answers,
          },
        },
      }),
    );
  });

  it("S09 transport 遇 askUserAnswer 切换 /api/chat/ask-user,普通消息保留默认体", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    renderThread();

    const prepare = transportMock.options?.prepareSendMessagesRequest as (arg: {
      id: string;
      messages: unknown[];
      body: Record<string, unknown>;
      trigger: string;
      messageId: string | undefined;
    }) => { api: string; body: Record<string, unknown> };

    const ask = prepare({
      id: "chat-1",
      messages: [],
      body: {
        agentId: "agt-1",
        sessionId: "s-1",
        askUserAnswer: {
          replyId: "reply-1",
          toolCallId: "call-1",
          answers,
        },
      },
      trigger: "submit-message",
      messageId: "reply-1",
    });
    expect(ask.api).toBe("/api/chat/ask-user");
    expect(ask.body).toEqual({
      agentId: "agt-1",
      sessionId: "s-1",
      replyId: "reply-1",
      toolCallId: "call-1",
      answers,
    });

    const normal = prepare({
      id: "chat-1",
      messages: [{ id: "u-1" }],
      body: { agentId: "agt-1", sessionId: "s-1" },
      trigger: "submit-message",
      messageId: "u-1",
    });
    expect(normal.api).toBe("/api/chat");
    expect(normal.body).toMatchObject({
      agentId: "agt-1",
      sessionId: "s-1",
      messages: [{ id: "u-1" }],
    });
  });

  it("S25 存在待作答卡片时先中断;中断失败不发新消息,卡片保留并提示重试", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: historyWith(askUserData("pending")),
    });
    chatApi.fetchChatInterrupt.mockResolvedValue({
      ok: false,
      error: "AI_ASK_USER_INTERRUPT_FAILED",
    });
    renderThread();
    await screen.findByText("今天先学哪一块?");

    fireEvent.change(screen.getByPlaceholderText("输入消息"), {
      target: { value: "先回答别的" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() =>
      expect(chatApi.fetchChatInterrupt).toHaveBeenCalledWith("agt-1", "s-1"),
    );
    expect(
      await screen.findByText(chatMessages.askUser.interruptFailed),
    ).toBeDefined();
    expect(chatState.sendMessage).not.toHaveBeenCalled();
    expect(
      (screen.getByRole("radio", { name: /日历/ }) as HTMLInputElement)
        .disabled,
    ).toBe(false);
  });

  it("S11 挂起中断成功:卡片置 deferred 后正常发送新消息", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: historyWith(askUserData("pending")),
    });
    chatApi.fetchChatInterrupt.mockResolvedValue({
      ok: true,
      data: { interrupted: true, toolCallIds: ["call-1"] },
    });
    renderThread();
    await screen.findByText("今天先学哪一块?");

    fireEvent.change(screen.getByPlaceholderText("输入消息"), {
      target: { value: "先回答别的" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    await waitFor(() =>
      expect(chatState.sendMessage).toHaveBeenCalledWith(
        { text: "先回答别的" },
        { body: { agentId: "agt-1", sessionId: "s-1" } },
      ),
    );
    const part = chatState.messages[0]?.parts[0] as {
      data?: { status?: string };
    };
    expect(part.data?.status).toBe("deferred");
  });

  it("S10 待稍后作答走普通触发携 deferredAskUserAnswer,成功后本地置 answered", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: historyWith(askUserData("deferred")),
    });
    renderThread();
    await screen.findByText("今天先学哪一块?");

    fireEvent.click(screen.getByText("日历"));
    fireEvent.click(screen.getByRole("button", { name: "提交答案" }));

    await waitFor(() =>
      expect(chatState.sendMessage).toHaveBeenCalledWith(
        {
          text: `${chatMessages.askUser.deferredAnswerPrefix}\n今天先学哪一块?: 日历`,
        },
        {
          body: {
            agentId: "agt-1",
            sessionId: "s-1",
            deferredAskUserAnswer: {
              replyId: "reply-1",
              toolCallId: "call-1",
              answers,
            },
          },
        },
      ),
    );
    await waitFor(() => {
      const part = chatState.messages[0]?.parts[0] as {
        data?: { status?: string };
      };
      expect(part.data?.status).toBe("answered");
    });
  });
});
