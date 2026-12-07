/**
 * 聊天线程测试(useChat 桩 + 历史拉取桩):双气泡文本渲染(assistant 经
 * markdown、user 保持纯文本)、发送接线逐请求附加 agent/会话目标、历史
 * 载入写回消息列、失败态呈现重试行、消息列吸底滚动;流式光标归实现细节。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";

import ChatThread from "@/features/chat/components/ChatThread";
import chatMessages from "@/locales/zh-CN/chat.json";

const chatState = vi.hoisted(() => ({
  messages: [] as Array<{
    id: string;
    role: string;
    parts: Array<{ type: string; text?: string }>;
  }>,
  sendMessage: vi.fn(),
  setMessages: vi.fn(),
  status: "ready",
  error: null as unknown,
  regenerate: vi.fn(),
}));

const chatApi = vi.hoisted(() => ({
  fetchChatMessages: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => chatState,
}));

vi.mock("@/api/chat", () => ({
  fetchChatMessages: chatApi.fetchChatMessages,
}));

vi.mock("@/api/contract", () => ({
  useApiFailureHandler: contractAspect.useApiFailureHandler,
}));

const handleApiFailure = vi.fn(
  async (
    _result: unknown,
    handlers: { onFailure: () => void },
  ): Promise<void> => {
    handlers.onFailure();
  },
);

afterEach(() => {
  cleanup();
  chatState.messages = [];
  chatState.status = "ready";
  chatState.error = null;
  chatState.sendMessage.mockReset();
  chatState.setMessages.mockReset();
  chatState.regenerate.mockReset();
  chatApi.fetchChatMessages.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

function renderThread() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

function rerenderThread(rerender: (ui: ReactElement) => void) {
  rerender(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

describe("ChatThread 聊天线程", () => {
  it("空消息列在历史落定后呈现迎接空态", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });

    renderThread();

    expect(
      await screen.findByText("嗨,我是你的学习伙伴,聊点什么?"),
    ).toBeDefined();
  });

  it("载入拉取历史:fetchChatMessages 带会话目标,setMessages 写回视图载荷", async () => {
    const history = [
      { id: "m-1", role: "user", parts: [{ type: "text", text: "历史一" }] },
    ];
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: history });

    renderThread();

    await waitFor(() =>
      expect(chatApi.fetchChatMessages).toHaveBeenCalledWith("agt-1", "s-1"),
    );
    expect(chatState.setMessages).toHaveBeenCalledWith(history);
  });

  it("历史装载中不呈现迎接空态", () => {
    chatApi.fetchChatMessages.mockReturnValue(new Promise(() => {}));

    renderThread();

    expect(screen.queryByText("嗨,我是你的学习伙伴,聊点什么?")).toBeNull();
  });

  it("历史失败呈现重试行,点重试重新拉取", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });

    renderThread();

    expect(await screen.findByText("历史消息加载失败")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    await waitFor(() =>
      expect(chatApi.fetchChatMessages).toHaveBeenCalledTimes(2),
    );
  });

  it("双气泡按角色渲染文本", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "在的" }] },
    ];

    renderThread();

    expect(await screen.findByText("在吗")).toBeDefined();
    expect(screen.getByText("在的")).toBeDefined();
  });

  it("发送接线:sendMessage 携文本与 agent/会话目标,输入清空", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    renderThread();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "帮我看看今天怎么安排" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));

    expect(chatState.sendMessage).toHaveBeenCalledWith(
      { text: "帮我看看今天怎么安排" },
      { body: { agentId: "agt-1", sessionId: "s-1" } },
    );
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("");
  });

  it("失败态呈现重试行,点重试回调 regenerate", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "" }] },
    ];
    chatState.error = new Error("stream broken");

    renderThread();

    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    expect(chatState.regenerate).toHaveBeenCalledTimes(1);
  });

  it("assistant 气泡经 markdown 渲染,user 气泡保持纯文本", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "**在吗**" }] },
      {
        id: "a-1",
        role: "assistant",
        parts: [{ type: "text", text: "先挑**不会里**第一章" }],
      },
    ];

    renderThread();

    expect(
      await screen.findByText("不会里").then((el) => el.closest("strong")),
    ).not.toBeNull();
    expect(screen.getByText("**在吗**")).toBeDefined();
  });

  it("历史落定与流式更新时消息列吸底滚动", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    const scrollSpy = vi.spyOn(HTMLElement.prototype, "scrollTop", "set");
    try {
      const { rerender } = renderThread();

      await screen.findByText("嗨,我是你的学习伙伴,聊点什么?");
      const settledCalls = scrollSpy.mock.calls.length;
      expect(settledCalls).toBeGreaterThan(0);

      chatState.status = "streaming";
      chatState.messages = [
        { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
        {
          id: "a-1",
          role: "assistant",
          parts: [{ type: "text", text: "在的" }],
        },
      ];
      rerenderThread(rerender);

      await waitFor(() =>
        expect(scrollSpy.mock.calls.length).toBeGreaterThan(settledCalls),
      );
    } finally {
      scrollSpy.mockRestore();
    }
  });
});
