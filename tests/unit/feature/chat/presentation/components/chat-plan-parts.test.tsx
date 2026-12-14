/**
 * ChatThread 计划交互部件测试(useChat 桩 + 计划 store 桩):计划删除确认
 * 卡片 data part 渲染(计划名 + 确认/取消)、确认点击 → 标记请求(复用
 * confirm-delete 端点,域无关)+ sendMessage 通知 AI 继续执行删除段、
 * 取消点击 → 仅 sendMessage 通知、变更事件经 onData → 计划失效入口
 * (S-06/07/08,前端半边)。形态对齐 chat-calendar-parts.test.tsx(AXY-35)。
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
}));

const calendarApi = vi.hoisted(() => ({
  confirmCalendarDelete: vi.fn(),
}));

const planStore = vi.hoisted(() => {
  const invalidateAll = vi.fn();
  return {
    invalidateAll,
    usePlanStore: {
      getState: () => ({ invalidateAll }),
    },
  };
});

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

vi.mock("@/feature/chat/requests", () => ({
  fetchChatMessages: chatApi.fetchChatMessages,
}));

vi.mock("@/feature/calendar/requests", () => ({
  confirmCalendarDelete: calendarApi.confirmCalendarDelete,
}));

vi.mock("@/feature/plan/presentation/store", () => planStore);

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
  calendarApi.confirmCalendarDelete.mockReset();
  planStore.invalidateAll.mockReset();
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

const planConfirmMessage = {
  id: "m-1",
  role: "assistant",
  parts: [
    { type: "text", text: "要删除这个计划吗?" },
    {
      type: "data-plan-delete-confirm",
      id: "req-1",
      data: { requestId: "req-1", planId: "plan-1", planName: "三周复习计划" },
    },
  ],
};

describe("ChatThread 计划确认卡片部件(S-06/07/08)", () => {
  it("确认卡片 part → 渲染卡片:目标计划名可见,确认/取消可点", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [planConfirmMessage];

    renderThread();

    expect(await screen.findByDisplayValue("三周复习计划")).toBeDefined();
    expect(screen.getByRole("button", { name: "删除" })).toBeDefined();
    expect(screen.getByRole("button", { name: "取消" })).toBeDefined();
  });

  it("点击确认 → 先标记确认(复用 confirm-delete 端点),成功后 sendMessage 通知 AI 继续删除段", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [planConfirmMessage];
    calendarApi.confirmCalendarDelete.mockResolvedValue({ ok: true });

    renderThread();
    fireEvent.click(await screen.findByRole("button", { name: "删除" }));

    await waitFor(() =>
      expect(calendarApi.confirmCalendarDelete).toHaveBeenCalledWith("req-1"),
    );
    await waitFor(() => expect(chatState.sendMessage).toHaveBeenCalled());
  });

  it("标记失败(确认缺失/过期)→ 错误态呈现,不触发 sendMessage", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [planConfirmMessage];
    calendarApi.confirmCalendarDelete.mockResolvedValue({
      ok: false,
      error: "AI_PLAN_CONFIRM_MISSING",
    });

    renderThread();
    fireEvent.click(await screen.findByRole("button", { name: "删除" }));

    await waitFor(() =>
      expect(calendarApi.confirmCalendarDelete).toHaveBeenCalledWith("req-1"),
    );
    expect(chatState.sendMessage).not.toHaveBeenCalled();
    expect(screen.getByText("该确认请求已失效,请重新发起删除")).toBeDefined();
  });

  it("点击取消 → 仅 sendMessage 通知 AI(不调标记接口)", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });
    chatState.messages = [planConfirmMessage];

    renderThread();
    fireEvent.click(await screen.findByRole("button", { name: "取消" }));

    await waitFor(() => expect(chatState.sendMessage).toHaveBeenCalled());
    expect(calendarApi.confirmCalendarDelete).not.toHaveBeenCalled();
  });
});

describe("ChatThread 计划变更事件消费(S-01~S-05)", () => {
  it("onData 收到 data-plan-changed → 调计划失效入口一次", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });

    renderThread();
    const options = chatState.options as {
      onData?: (part: { type: string; data: unknown }) => void;
    };
    options.onData?.({
      type: "data-plan-changed",
      data: { action: "created", planId: "plan-1", entryId: null },
    });

    expect(planStore.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it("onData 混合数据部件 → 仅计划变更部件触发失效(其他部件零触发)", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({ ok: true, data: [] });

    renderThread();
    const options = chatState.options as {
      onData?: (part: { type: string; data: unknown }) => void;
    };
    options.onData?.({
      type: "data-plan-changed",
      data: { action: "created", planId: "plan-1", entryId: null },
    });
    options.onData?.({ type: "data-other", data: {} });
    options.onData?.({
      type: "data-plan-changed",
      data: { action: "collected", planId: "plan-1", entryId: "entry-1" },
    });

    expect(planStore.invalidateAll).toHaveBeenCalledTimes(2);
  });
});
