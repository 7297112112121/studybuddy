/**
 * ChatThread 日程交互部件测试(useChat 桩 + 日历 store 桩):旧删除确认
 * 卡片部件不再渲染(AXY-67 下线),变更事件经 onData → 日历失效入口
 * (S-21 旧链路清理后日历域仍消费变更事件)。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import ChatThread from "@/feature/chat/presentation/components/ChatThread";
import chatMessages from "@/share/locales/zh-CN/chat.json";

const chatState = vi.hoisted(() => ({
  options: null as Record<string, unknown> | null,
  messages: [] as Array<{
    id: string;
    role: string;
    parts: Array<Record<string, unknown>>;
  }>,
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

const calendarStore = vi.hoisted(() => {
  const invalidateAll = vi.fn();
  return {
    invalidateAll,
    useCalendarStore: {
      getState: () => ({ invalidateAll }),
    },
  };
});

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: (options: Record<string, unknown>) => {
    chatState.options = options;
    return chatState;
  },
}));

vi.mock("ai", () => ({ DefaultChatTransport: vi.fn() }));

vi.mock("@/feature/chat/requests", () => chatApi);

vi.mock("@/feature/calendar/presentation/store", () => calendarStore);

vi.mock("@/share/api/contract", () => ({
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
  chatState.options = null;
  chatState.messages = [];
  chatState.status = "ready";
  chatState.error = null;
  chatState.sendMessage.mockReset();
  chatState.setMessages.mockReset();
  chatState.regenerate.mockReset();
  chatApi.fetchChatMessages.mockReset();
  chatApi.fetchChatInterrupt.mockReset();
  calendarStore.invalidateAll.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

beforeEach(() => {
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

function renderThread() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

describe("ChatThread 旧删除确认部件下线(S-21)", () => {
  it("旧 data-calendar-delete-confirm 部件不再渲染确认卡片", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.messages = [
      {
        id: "m-1",
        role: "assistant",
        parts: [
          { type: "text", text: "要删除这条日程吗?" },
          {
            type: "data-calendar-delete-confirm",
            id: "req-1",
            data: { requestId: "req-1", entryId: "entry-1", title: "周会" },
          },
        ],
      },
    ];

    renderThread();

    expect(await screen.findByText("要删除这条日程吗?")).toBeDefined();
    expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
    expect(screen.queryByRole("button", { name: "取消" })).toBeNull();
  });
});

describe("ChatThread 变更事件消费(S-01/02)", () => {
  it("onData 收到 data-calendar-changed → 调日历失效入口一次", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });

    renderThread();
    const options = chatState.options as {
      onData?: (part: { type: string; data: unknown }) => void;
    };
    options.onData?.({
      type: "data-calendar-changed",
      data: { action: "created", entryId: "entry-1" },
    });

    expect(calendarStore.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it("onData 其他数据部件 → 不触发日历失效", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });

    renderThread();
    const options = chatState.options as {
      onData?: (part: { type: string; data: unknown }) => void;
    };
    options.onData?.({ type: "data-other", data: {} });

    expect(calendarStore.invalidateAll).not.toHaveBeenCalled();
  });
});
