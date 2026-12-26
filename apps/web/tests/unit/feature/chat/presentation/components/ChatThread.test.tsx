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

import ChatThread from "@/feature/chat/presentation/components/ChatThread";
import chatMessages from "@/share/locales/zh-CN/chat.json";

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

const chatTransport = vi.hoisted(() => ({
  DefaultChatTransport: vi.fn(),
}));

const classroomStoreMock = vi.hoisted(() => ({
  getState: vi.fn(() => ({
    flushForAiRound: vi.fn().mockResolvedValue(undefined),
    onClassroomChanged: vi.fn(),
  })),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: () => chatState,
}));

vi.mock("ai", () => ({
  DefaultChatTransport: chatTransport.DefaultChatTransport,
}));

vi.mock("@/feature/chat/requests", () => ({
  fetchChatMessages: chatApi.fetchChatMessages,
}));

vi.mock("@/feature/classroom/presentation/store", () => ({
  useClassroomStore: classroomStoreMock,
}));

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
  chatState.messages = [];
  chatState.status = "ready";
  chatState.error = null;
  chatState.sendMessage.mockReset();
  chatState.setMessages.mockReset();
  chatState.regenerate.mockReset();
  chatApi.fetchChatMessages.mockReset();
  chatTransport.DefaultChatTransport.mockClear();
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
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });

    renderThread();

    expect(
      await screen.findByText("嗨,我是你的学习伙伴,聊点什么?"),
    ).toBeDefined();
  });

  it("载入拉取历史:fetchChatMessages 带会话目标,setMessages 写回视图载荷", async () => {
    const history = [
      { id: "m-1", role: "user", parts: [{ type: "text", text: "历史一" }] },
    ];
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: history, usage: { usedTokens: 0 }, contextLimit: null },
    });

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
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "在的" }] },
    ];

    renderThread();

    expect(await screen.findByText("在吗")).toBeDefined();
    expect(screen.getByText("在的")).toBeDefined();
  });

  it("发送接线:sendMessage 携文本与 agent/会话目标,输入清空", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    renderThread();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "帮我看看今天怎么安排" },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    // send 现为 async(先 flushForAiRound 再上抛):等一拍微任务再断言
    await Promise.resolve();

    expect(chatState.sendMessage).toHaveBeenCalledWith(
      { text: "帮我看看今天怎么安排" },
      { body: { agentId: "agt-1", sessionId: "s-1" } },
    );
    // setValue("") 在 await 后的续体里执行,React 刷新需经 waitFor(act)落地
    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe(
        "",
      ),
    );
  });

  it("失败态呈现重试行,点重试回调 regenerate", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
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
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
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
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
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

  it("transport 指向自有触发端点", () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });

    renderThread();

    expect(chatTransport.DefaultChatTransport).toHaveBeenCalledWith({
      api: "/api/chat",
      prepareSendMessagesRequest: expect.any(Function),
    });
  });

  it("初始呈现装载中文案,输入区空值待发", () => {
    chatApi.fetchChatMessages.mockReturnValue(new Promise(() => {}));

    renderThread();

    expect(screen.getByText("正在载入会话消息…")).toBeDefined();
    const textarea = screen.getByRole("textbox") as HTMLTextAreaElement;
    expect(textarea.value).toBe("");
    expect(textarea.maxLength).toBe(2000);
    expect(textarea.placeholder).toBe("输入消息");
    expect(
      (screen.getByRole("button", { name: "发送" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(screen.getByText("0 / 2000")).toBeDefined();
  });

  it("空文本与纯空白不触发发送", () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    renderThread();

    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    expect(chatState.sendMessage).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "   " },
    });
    expect(
      (screen.getByRole("button", { name: "发送" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    expect(chatState.sendMessage).not.toHaveBeenCalled();
  });

  it("提交中状态发送禁用、占位切忙碌文案", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.status = "submitted";

    renderThread();

    await screen.findByText("嗨,我是你的学习伙伴,聊点什么?");
    expect(
      (screen.getByRole("button", { name: "发送" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("textbox") as HTMLTextAreaElement).placeholder,
    ).toBe("伙伴回复中…");
  });

  it("发送文本去除首尾空白后上抛", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    renderThread();
    await screen.findByText("嗨,我是你的学习伙伴,聊点什么?");

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "  帮我看看今天怎么安排  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    // send 现为 async(先 flushForAiRound 再上抛):等一拍微任务再断言
    await Promise.resolve();

    expect(chatState.sendMessage).toHaveBeenCalledWith(
      { text: "帮我看看今天怎么安排" },
      { body: { agentId: "agt-1", sessionId: "s-1" } },
    );
  });

  it("流式光标不挂 user 气泡:末条为 user 时无光标", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.status = "streaming";
    chatState.messages = [
      {
        id: "a-1",
        role: "assistant",
        parts: [{ type: "text", text: "在的" }],
      },
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
    ];

    const { container } = renderThread();

    await screen.findByText("在吗");
    expect(container.querySelectorAll("span.animate-pulse")).toHaveLength(0);
  });

  it("流式态发送禁用、占位切忙碌文案,流式光标只挂在末条 assistant 气泡", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.status = "streaming";
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "在的" }] },
    ];

    const { container } = renderThread();

    await screen.findByText("在吗");
    expect(
      (screen.getByRole("button", { name: "发送" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("textbox") as HTMLTextAreaElement).placeholder,
    ).toBe("伙伴回复中…");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(
      false,
    );
    const cursors = container.querySelectorAll("span.animate-pulse");
    expect(cursors).toHaveLength(1);
    expect(cursors[0].closest(".relative")?.textContent).toContain("在的");
  });

  it("非流式态不呈现流式光标,气泡按角色挂对齐与配色样式类", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      { id: "a-1", role: "assistant", parts: [{ type: "text", text: "在的" }] },
    ];

    const { container } = renderThread();

    await screen.findByText("在吗");
    expect(container.querySelectorAll("span.animate-pulse")).toHaveLength(0);
    const userBubble = screen.getByText("在吗").closest("div")!;
    expect(userBubble.className).toContain("bg-primary");
    expect(userBubble.parentElement?.className).toBe(
      "flex flex-col gap-2 items-end",
    );
    const assistantBubble = screen.getByText("在的").closest("div")!;
    expect(assistantBubble.className).toContain("bg-muted");
    expect(assistantBubble.parentElement?.className).toBe(
      "flex flex-col gap-2 items-start",
    );
    expect(assistantBubble.className).toContain("max-w-[70%]");
  });

  it("多轮消息下流式光标只挂最后一条 assistant", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.status = "streaming";
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      {
        id: "a-1",
        role: "assistant",
        parts: [{ type: "text", text: "第一章回复" }],
      },
      {
        id: "a-2",
        role: "assistant",
        parts: [{ type: "text", text: "第二章回复" }],
      },
    ];

    const { container } = renderThread();

    await screen.findByText("第一章回复");
    const cursors = container.querySelectorAll("span.animate-pulse");
    expect(cursors).toHaveLength(1);
    expect(cursors[0].closest(".relative")?.textContent).toContain(
      "第二章回复",
    );
  });

  it("流式失败只命中末条 assistant:前者保持正文,后者呈现失败行,输入禁用", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
      {
        id: "a-1",
        role: "assistant",
        parts: [{ type: "text", text: "第一章回复" }],
      },
      {
        id: "a-2",
        role: "assistant",
        parts: [{ type: "text", text: "第二章回复" }],
      },
    ];
    chatState.error = new Error("stream broken");

    const { container } = renderThread();

    await screen.findByText("这条没送达,点一下重试");
    expect(screen.queryByText("第二章回复")).toBeNull();
    expect(screen.getByText("第一章回复")).toBeDefined();
    const failedRow = screen.getByText("这条没送达,点一下重试").closest("div")!;
    expect(failedRow.className).toContain("border-destructive");
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).disabled).toBe(
      true,
    );
    expect(container.querySelectorAll("span.animate-pulse")).toHaveLength(0);
  });

  it("多段文本拼接为连续正文,非文本部件不计入正文", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.messages = [
      {
        id: "a-1",
        role: "assistant",
        parts: [
          { type: "text", text: "先挑" },
          { type: "text", text: "第一章" },
        ],
      },
      {
        id: "a-2",
        role: "assistant",
        parts: [{ type: "step-start" }, { type: "text", text: "正文" }],
      },
    ];

    renderThread();

    await screen.findByText("先挑第一章");
    const bubble = screen.getByText("正文").closest("div")!;
    expect(bubble.textContent).toBe("正文");
  });

  it("assistant 气泡按元素映射挂轻量排版样式类", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    chatState.messages = [
      {
        id: "a-1",
        role: "assistant",
        parts: [
          {
            type: "text",
            text: [
              "# 一级标题",
              "## 二级标题",
              "### 三级标题",
              "",
              "段落**加粗***斜体*`行内码`",
              "",
              "- 甲",
              "- 乙",
              "",
              "1. 一",
              "2. 二",
              "",
              "> 引用块",
              "",
              "[链接](https://example.com)",
              "",
              "```",
              "代码块",
              "```",
            ].join("\n"),
          },
        ],
      },
    ];

    const { container } = renderThread();

    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByRole("heading", { level: 1 }).className).toBe(
      "my-2 text-base font-semibold first:mt-0",
    );
    expect(screen.getByRole("heading", { level: 2 }).className).toBe(
      "my-2 text-base font-semibold first:mt-0",
    );
    expect(screen.getByRole("heading", { level: 3 }).className).toBe(
      "my-2 text-sm font-semibold first:mt-0",
    );
    expect(container.querySelector("p")?.className).toBe(
      "my-2 first:mt-0 last:mb-0",
    );
    expect(container.querySelector("strong")?.className).toBe("font-semibold");
    expect(container.querySelector("em")?.className).toBe("italic");
    expect(container.querySelector("ul")?.className).toBe(
      "my-2 list-disc pl-5 last:mb-0",
    );
    expect(container.querySelector("ol")?.className).toBe(
      "my-2 list-decimal pl-5 last:mb-0",
    );
    for (const li of container.querySelectorAll("li")) {
      expect(li.className).toBe("my-1 leading-6");
    }
    expect(container.querySelector("p code")?.className).toBe(
      "rounded bg-foreground/10 px-1 py-0.5 font-mono text-[0.85em]",
    );
    const pre = container.querySelector("pre")!;
    expect(pre.className).toContain("overflow-x-auto");
    expect(pre.className).toContain("bg-foreground/10");
    expect(pre.className).toContain("font-mono");
    expect(pre.querySelector("code")).not.toBeNull();
    const link = container.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("https://example.com");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noreferrer");
    expect(link.className).toBe("text-primary underline underline-offset-2");
    expect(container.querySelector("blockquote")?.className).toBe(
      "my-2 border-l-2 border-border pl-3 text-muted-foreground",
    );
  });

  it("目标切换重拉历史,过期响应整体丢弃不覆盖新数据", async () => {
    const resolvers: Array<() => void> = [];
    chatApi.fetchChatMessages.mockImplementation(
      (_agentId: string, sessionId: string) =>
        new Promise((resolve) => {
          resolvers.push(() =>
            resolve({
              ok: true,
              data: {
                messages: [
                  {
                    id: `m-${sessionId}`,
                    role: "user",
                    parts: [{ type: "text", text: sessionId }],
                  },
                ],
                usage: { usedTokens: 0 },
                contextLimit: null,
              },
            }),
          );
        }),
    );

    const { rerender } = renderThread();
    rerender(
      <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
        <ChatThread target={{ agentId: "agt-1", sessionId: "s-2" }} />
      </NextIntlClientProvider>,
    );
    await waitFor(() =>
      expect(chatApi.fetchChatMessages).toHaveBeenCalledTimes(2),
    );

    resolvers[1]();
    await waitFor(() =>
      expect(chatState.setMessages).toHaveBeenCalledWith([
        {
          id: "m-s-2",
          role: "user",
          parts: [{ type: "text", text: "s-2" }],
        },
      ]),
    );

    resolvers[0]();
    await waitFor(() =>
      expect(chatApi.fetchChatMessages).toHaveBeenCalledTimes(2),
    );
    expect(chatState.setMessages).toHaveBeenLastCalledWith([
      {
        id: "m-s-2",
        role: "user",
        parts: [{ type: "text", text: "s-2" }],
      },
    ]);
  });

  it("滚动距底小于阈值保持吸底,更新后仍贴底滚动", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    const { container, rerender } = renderThread();
    await screen.findByText("嗨,我是你的学习伙伴,聊点什么?");

    const el = container.querySelector("div.overflow-y-auto")!;
    let scrollTopWrites = 0;
    Object.defineProperty(el, "scrollHeight", {
      configurable: true,
      value: 100,
    });
    Object.defineProperty(el, "clientHeight", {
      configurable: true,
      value: 60,
    });
    Object.defineProperty(el, "scrollTop", {
      configurable: true,
      get: () => 1,
      set: () => {
        scrollTopWrites += 1;
      },
    });
    const writesAfterMount = scrollTopWrites;

    fireEvent.scroll(el);
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
    ];
    rerender(
      <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
        <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
      </NextIntlClientProvider>,
    );
    await waitFor(() =>
      expect(scrollTopWrites).toBeGreaterThan(writesAfterMount),
    );
  });

  it("滚动距底达到阈值解除吸底,更新后不再贴底滚动", async () => {
    chatApi.fetchChatMessages.mockResolvedValue({
      ok: true,
      data: { messages: [], usage: { usedTokens: 0 }, contextLimit: null },
    });
    const { container, rerender } = renderThread();
    await screen.findByText("嗨,我是你的学习伙伴,聊点什么?");

    const el = container.querySelector("div.overflow-y-auto")!;
    let scrollTopWrites = 0;
    Object.defineProperty(el, "scrollHeight", {
      configurable: true,
      value: 100,
    });
    Object.defineProperty(el, "clientHeight", {
      configurable: true,
      value: 60,
    });
    Object.defineProperty(el, "scrollTop", {
      configurable: true,
      get: () => 0,
      set: () => {
        scrollTopWrites += 1;
      },
    });

    fireEvent.scroll(el);
    chatState.messages = [
      { id: "u-1", role: "user", parts: [{ type: "text", text: "在吗" }] },
    ];
    rerender(
      <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
        <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
      </NextIntlClientProvider>,
    );
    await waitFor(() =>
      expect(chatApi.fetchChatMessages).toHaveBeenCalledTimes(2),
    );
    expect(scrollTopWrites).toBe(0);
  });
});
