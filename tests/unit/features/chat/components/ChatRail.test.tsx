/**
 * 聊天轨组合层测试(chat store 与 useChat 全桩):装载成功挂选择器与
 * 线程、失败经失败分支策略呈现重试行、空会话呈现引导文案。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ChatRail from "@/features/chat/components/ChatRail";
import chatMessages from "@/locales/zh-CN/chat.json";

const railState = vi.hoisted(() => ({
  sessions: [] as Array<{ id: string; name: string | null; isRunning: boolean; updatedAt: string }>,
  target: null as { agentId: string; sessionId: string } | null,
  loaded: false,
  loadSessions: vi.fn(),
  selectTarget: vi.fn(),
}));

vi.mock("@/stores/chat", () => ({
  useChatStore: Object.assign(
    vi.fn((selector: (state: typeof railState) => unknown) => selector(railState)),
    { getState: () => railState },
  ),
}));

vi.mock("@/api/contract", () => ({
  useApiFailureHandler: () =>
    vi.fn(async (result, handlers) => {
      if (!result.ok) handlers.onFailure();
    }),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => ({
    messages: [],
    sendMessage: vi.fn(),
    status: "ready",
    error: null,
    regenerate: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  railState.sessions = [];
  railState.target = null;
  railState.loaded = false;
  railState.loadSessions.mockReset();
  railState.selectTarget.mockReset();
});

function renderRail() {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatRail />
    </NextIntlClientProvider>,
  );
}

describe("ChatRail 聊天轨组合层", () => {
  it("装载即发起首轮会话装载", () => {
    railState.loadSessions.mockResolvedValue({ ok: true, data: [] });

    renderRail();

    expect(railState.loadSessions).toHaveBeenCalledTimes(1);
  });

  it("装载成功且目标在场 → 选择器与线程挂载", () => {
    railState.loadSessions.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.sessions = [
      { id: "s-1", name: "期末周规划", isRunning: false, updatedAt: "2026-12-01T08:00:00Z" },
    ];
    railState.target = { agentId: "agt-1", sessionId: "s-1" };

    renderRail();

    expect(screen.getByTestId("chat-session-trigger")).toBeDefined();
    expect(screen.getByRole("textbox")).toBeDefined();
  });

  it("装载失败经失败分支策略呈现重试行", async () => {
    railState.loadSessions.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });

    renderRail();

    expect(await screen.findByText("会话加载失败,点击重试")).toBeDefined();
    expect(screen.getByRole("button", { name: "重试" })).toBeDefined();
  });

  it("装载成功但无会话 → 呈现引导文案", () => {
    railState.loadSessions.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.sessions = [];

    renderRail();

    expect(screen.getByText("AI 会话未就绪,请先完成会话种子")).toBeDefined();
  });
});
