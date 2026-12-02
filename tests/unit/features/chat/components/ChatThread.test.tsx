/**
 * 聊天线程测试(useChat 桩):双气泡文本渲染、发送接线逐请求附加
 * agent/会话目标、失败态呈现重试行且重试回调接线;流式光标归实现细节。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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
  status: "ready",
  error: null as unknown,
  regenerate: vi.fn(),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => chatState,
}));

afterEach(() => {
  cleanup();
  chatState.messages = [];
  chatState.status = "ready";
  chatState.error = null;
  chatState.sendMessage.mockReset();
  chatState.regenerate.mockReset();
});

function renderThread() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

describe("ChatThread 聊天线程", () => {
  it("空消息列呈现迎接空态", () => {
    renderThread();

    expect(screen.getByText("嗨,我是你的学习伙伴,聊点什么?")).toBeDefined();
  });

  it("双气泡按角色渲染文本", () => {
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "在的" }] },
    ];

    renderThread();

    expect(screen.getByText("在吗")).toBeDefined();
    expect(screen.getByText("在的")).toBeDefined();
  });

  it("发送接线:sendMessage 携文本与 agent/会话目标,输入清空", () => {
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

  it("失败态呈现重试行,点重试回调 regenerate", () => {
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "" }] },
    ];
    chatState.error = new Error("stream broken");

    renderThread();

    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    expect(chatState.regenerate).toHaveBeenCalledTimes(1);
  });
});
