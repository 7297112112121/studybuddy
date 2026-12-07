/**
 * 聊天轨组合层测试(chat store 全桩):装载成功挂 agent 选择器与线程、
 * 失败经失败分支策略呈现重试行、无 agent 呈现暂无文案、自动建会话失败
 * 呈现重试;真实链路归接口轨与 e2e 轨。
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
  agents: [] as Array<{ id: string; name: string; createdAt: string }>,
  selectedAgentId: null as string | null,
  target: null as { agentId: string; sessionId: string } | null,
  loaded: false,
  loadAgents: vi.fn(),
  selectAgent: vi.fn(),
}));

vi.mock("@/stores/chat", () => ({
  useChatStore: Object.assign(
    vi.fn((selector: (state: typeof railState) => unknown) => selector(railState)),
    { getState: () => railState },
  ),
}));

const failureDispatch = vi.hoisted(() =>
  vi.fn(async (result, handlers) => {
    if (!result.ok) handlers.onFailure();
  }),
);

vi.mock("@/api/contract", () => ({
  useApiFailureHandler: () => failureDispatch,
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
  railState.agents = [];
  railState.selectedAgentId = null;
  railState.target = null;
  railState.loaded = false;
  railState.loadAgents.mockReset();
  railState.selectAgent.mockReset();
  failureDispatch.mockClear();
});

function renderRail() {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatRail />
    </NextIntlClientProvider>,
  );
}

describe("ChatRail 聊天轨组合层", () => {
  it("装载即发起首轮 agent 装载", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });

    renderRail();

    expect(railState.loadAgents).toHaveBeenCalledTimes(1);
  });

  it("装载成功且目标在场 → agent 选择器与线程挂载", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };

    renderRail();

    expect(screen.getByTestId("chat-agent-trigger")).toBeDefined();
    expect(screen.getByRole("textbox")).toBeDefined();
  });

  it("装载失败经失败分支策略呈现重试行", async () => {
    railState.loadAgents.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });

    renderRail();

    expect(await screen.findByText("学习伙伴装载失败,点击重试")).toBeDefined();
    expect(screen.getByRole("button", { name: "重试" })).toBeDefined();
  });

  it("重试钮点击重发 agent 装载", async () => {
    railState.loadAgents
      .mockResolvedValueOnce({ ok: false, error: "LOAD_FAILED" })
      .mockResolvedValueOnce({ ok: true, data: [] });

    renderRail();
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    await waitFor(() => expect(railState.loadAgents).toHaveBeenCalledTimes(2));
  });

  it("装载成功无 agent → 呈现暂无文案,不呈现任何出口", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [];

    renderRail();

    expect(
      screen.getByText("暂无 Agent,请联系管理员配置"),
    ).toBeDefined();
    expect(screen.queryByTestId("chat-agent-trigger")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("自动建会话失败呈现失败重试行,重试重发 selectAgent", async () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    railState.selectAgent.mockResolvedValue({
      ok: false,
      error: "SAVE_FAILED",
    });

    renderRail();
    // 自动建会话在 selectAgent 编排内,经下拉选择触发失败路径
    fireEvent.click(screen.getByTestId("chat-agent-trigger"));
    fireEvent.click(screen.getByRole("option", { name: "学习规划师" }));

    expect(await screen.findByText("会话创建失败,点击重试")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    await waitFor(() =>
      expect(railState.selectAgent).toHaveBeenLastCalledWith("agt-1"),
    );
  });

  it("下拉选中 agent 回调 selectAgent 携 agent id 上抛", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
      { id: "agt-2", name: "答疑伙伴", createdAt: "2026-12-02T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    railState.selectAgent.mockResolvedValue({ ok: true });

    renderRail();
    fireEvent.click(screen.getByTestId("chat-agent-trigger"));
    fireEvent.click(screen.getByRole("option", { name: "答疑伙伴" }));

    expect(railState.selectAgent).toHaveBeenCalledWith("agt-2");
  });
});
