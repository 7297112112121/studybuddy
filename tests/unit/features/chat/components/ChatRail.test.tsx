/**
 * 聊天轨组合层测试(chat store 与 useChat 全桩):装载成功挂选择器与
 * 线程、失败经失败分支策略呈现重试行、空会话呈现引导文案。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ChatRail from "@/features/chat/components/ChatRail";
import chatMessages from "@/locales/zh-CN/chat.json";

const railState = vi.hoisted(() => ({
  sessions: [] as Array<{ id: string; name: string | null; isRunning: boolean; updatedAt: string }>,
  target: null as { agentId: string; sessionId: string } | null,
  loaded: false,
  loadSessions: vi.fn(),
  selectTarget: vi.fn(),
  createSession: vi.fn(),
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
  // 线程挂载的历史读同经本切面,桩空载荷防未处理 rejection
  requestContractResult: vi.fn(async () => ({ ok: true, data: [] })),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => ({
    messages: [],
    sendMessage: vi.fn(),
    setMessages: vi.fn(),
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
  railState.createSession.mockReset();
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

  it("正常态与空态均呈现新建会话入口,点击回调 createSession", async () => {
    railState.loadSessions.mockResolvedValue({ ok: true, data: [] });
    railState.createSession.mockResolvedValue({ ok: true, data: { id: "s-new" } });

    // 空态:引导文案旁呈现新建入口
    railState.loaded = true;
    railState.sessions = [];
    const { rerender } = render(
      <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
        <ChatRail />
      </NextIntlClientProvider>,
    );
    expect(screen.getByRole("button", { name: "新建会话" })).toBeDefined();

    // 正常态:选择器上方同款入口
    railState.loaded = true;
    railState.sessions = [
      { id: "s-1", name: "期末周规划", isRunning: false, updatedAt: "2026-12-01T08:00:00Z" },
    ];
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    rerender(
      <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
        <ChatRail />
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "新建会话" }));

    await waitFor(() =>
      expect(railState.createSession).toHaveBeenCalledTimes(1),
    );
  });

  it("创建失败呈现失败文案", async () => {
    railState.loadSessions.mockResolvedValue({ ok: true, data: [] });
    railState.createSession.mockResolvedValue({
      ok: false,
      error: "SAVE_FAILED",
    });
    railState.loaded = true;
    railState.sessions = [
      { id: "s-1", name: "期末周规划", isRunning: false, updatedAt: "2026-12-01T08:00:00Z" },
    ];
    railState.target = { agentId: "agt-1", sessionId: "s-1" };

    renderRail();
    fireEvent.click(screen.getByRole("button", { name: "新建会话" }));

    expect(await screen.findByText("创建失败,请重试")).toBeDefined();
  });
});
