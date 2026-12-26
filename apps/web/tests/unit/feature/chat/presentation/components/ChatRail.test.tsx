/**
 * 聊天轨组合层测试(chat store 全桩):单栏状态切换——默认 agent 列表面板
 * 不挂线程、点选目标解析成功切入聊天面板、返回钮回流、失败经失败分支
 * 策略呈现重试行;真实链路归接口轨与 e2e 轨。
 * (AXY-31:管家触达接线与用户角色分组随域退役移除。)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ChatRail from "@/feature/chat/presentation/components/ChatRail";
import { requestContractResult } from "@/share/api/contract";
import chatMessages from "@/share/locales/zh-CN/chat.json";

const railState = vi.hoisted(() => ({
  agents: [] as Array<{ id: string; name: string; createdAt: string }>,
  selectedAgentId: null as string | null,
  target: null as { agentId: string; sessionId: string } | null,
  loaded: false,
  loadAgents: vi.fn(),
  selectAgent: vi.fn(),
}));

vi.mock("@/feature/chat/presentation/store", () => ({
  useChatStore: Object.assign(
    vi.fn((selector: (state: typeof railState) => unknown) =>
      selector(railState),
    ),
    { getState: () => railState },
  ),
}));

const failureDispatch = vi.hoisted(() =>
  vi.fn(async (result, handlers) => {
    if (!result.ok) handlers.onFailure();
  }),
);

vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: () => failureDispatch,
  // 线程挂载的历史读同经本切面,按端点分发空载荷防未处理 rejection
  requestContractResult: vi.fn(),
}));

const stubContractByRoute = (fn: ReturnType<typeof vi.fn>): void => {
  fn.mockImplementation(async (url?: unknown) => {
    const path = typeof url === "string" ? url : "";
    if (path.includes("/api/chat/messages")) {
      return {
        ok: true,
        data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
      } as never;
    }
    return { ok: true, data: [] } as never;
  });
};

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

beforeEach(() => {
  // 预览/历史读统一走契约切面桩:按端点分发默认空载荷,预览用例各自覆写
  const stub = vi.mocked(requestContractResult);
  stub.mockReset();
  stubContractByRoute(stub);
});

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
  return render(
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

  it("装载成功且目标在场 → 默认呈现列表面板,不挂线程", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };

    renderRail();

    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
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

  it("装载成功无 agent → 呈现空态文案,不呈现任何出口", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [];

    renderRail();

    expect(screen.getByText("暂无可用的学习伙伴,请联系管理员")).toBeDefined();
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("列表面板在场即拉预览并呈现最近消息摘要", async () => {
    vi.mocked(requestContractResult).mockResolvedValue({
      ok: true,
      data: [
        {
          agentId: "agt-1",
          preview: "最新消息预览文本",
          updatedAt: "2026-12-19T09:00:00Z",
        },
      ],
    } as never);
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];

    renderRail();

    await waitFor(() =>
      expect(screen.getByText("最新消息预览文本")).toBeDefined(),
    );
  });

  it("预览拉取失败静默:列表照常呈现,失败分支不触发", async () => {
    vi.mocked(requestContractResult).mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    } as never);
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];

    renderRail();

    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
    expect(failureDispatch).not.toHaveBeenCalled();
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
    // 点选即聊:列表项直选触发 selectAgent,失败路径随之呈现
    fireEvent.click(screen.getByRole("option", { name: "学习规划师" }));

    expect(await screen.findByText("会话创建失败,点击重试")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    await waitFor(() =>
      expect(railState.selectAgent).toHaveBeenLastCalledWith("agt-1"),
    );
  });

  it("点选 agent → 目标解析成功切换为该 agent 聊天面板,selectAgent 携 id 上抛", async () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
      { id: "agt-2", name: "答疑伙伴", createdAt: "2026-12-02T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    railState.selectAgent.mockImplementation(async (agentId: string) => {
      railState.selectedAgentId = agentId;
      railState.target = { agentId, sessionId: "s-2" };
      return { ok: true };
    });

    renderRail();
    fireEvent.click(screen.getByRole("option", { name: "答疑伙伴" }));

    await waitFor(() => expect(screen.getByRole("textbox")).toBeDefined());
    expect(railState.selectAgent).toHaveBeenCalledWith("agt-2");
    expect(failureDispatch).not.toHaveBeenCalled();
    expect(screen.queryByText("会话创建失败,点击重试")).toBeNull();
  });

  it("聊天面板返回钮回流列表面板", async () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    railState.selectAgent.mockResolvedValue({ ok: true });

    renderRail();
    fireEvent.click(screen.getByRole("option", { name: "学习规划师" }));
    await waitFor(() => expect(screen.getByRole("textbox")).toBeDefined());

    fireEvent.click(screen.getByRole("button", { name: "返回列表" }));

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
  });

  it("首轮装载成功不进入失败分支", async () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });

    renderRail();
    await act(async () => {});

    expect(failureDispatch).not.toHaveBeenCalled();
    expect(screen.queryByText("学习伙伴装载失败,点击重试")).toBeNull();
  });

  it("首轮装载竞态过期返回 null → 不进入失败分支", async () => {
    railState.loadAgents.mockResolvedValue(null);

    renderRail();
    await act(async () => {});

    expect(failureDispatch).not.toHaveBeenCalled();
    expect(screen.queryByText("学习伙伴装载失败,点击重试")).toBeNull();
  });

  it("改选 agent 竞态过期返回 null → 不进入建会话失败分支", async () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    railState.selectAgent.mockResolvedValue(null);

    renderRail();
    fireEvent.click(screen.getByRole("option", { name: "学习规划师" }));
    await act(async () => {});

    expect(failureDispatch).not.toHaveBeenCalled();
    expect(screen.queryByText("会话创建失败,点击重试")).toBeNull();
  });

  it("首轮装载未落定 → 呈现装载中文案", () => {
    railState.loadAgents.mockReturnValue(new Promise(() => {}));

    renderRail();

    expect(screen.getByText("正在连接学习伙伴…")).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("option")).toBeNull();
  });

  it("装载落定但聊天目标未解析 → 默认列表面板在场,不挂线程", () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = "agt-1";
    railState.target = null;

    renderRail();

    expect(screen.getByRole("option", { name: "学习规划师" })).toBeDefined();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByText("正在连接学习伙伴…")).toBeNull();
  });

  it("重试装载成功后失败态解除,失败分支不再二次分派", async () => {
    railState.loadAgents
      .mockResolvedValueOnce({ ok: false, error: "LOAD_FAILED" })
      .mockResolvedValueOnce({ ok: true, data: [] });

    renderRail();
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    await waitFor(() => expect(railState.loadAgents).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("学习伙伴装载失败,点击重试")).toBeNull();
    expect(failureDispatch).toHaveBeenCalledTimes(1);
  });

  it("重试装载仍失败 → 失败分支二次分派,失败文案保持", async () => {
    railState.loadAgents.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });

    renderRail();
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    await waitFor(() => expect(failureDispatch).toHaveBeenCalledTimes(2));
    expect(screen.getByText("学习伙伴装载失败,点击重试")).toBeDefined();
  });

  it("自动建会话失败时无选中目标 → 重试携空 agent id 重发 selectAgent", async () => {
    railState.loadAgents.mockResolvedValue({ ok: true, data: [] });
    railState.loaded = true;
    railState.agents = [
      { id: "agt-1", name: "学习规划师", createdAt: "2026-12-01T08:00:00Z" },
    ];
    railState.selectedAgentId = null;
    railState.target = { agentId: "agt-1", sessionId: "s-1" };
    railState.selectAgent.mockResolvedValue({
      ok: false,
      error: "SAVE_FAILED",
    });

    renderRail();
    fireEvent.click(screen.getByRole("option", { name: "学习规划师" }));
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    await waitFor(() => expect(railState.selectAgent).toHaveBeenCalledTimes(2));
    expect(railState.selectAgent).toHaveBeenLastCalledWith("");
  });
});
