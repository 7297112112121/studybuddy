/**
 * 聊天线程附件链路测试(useChat 桩 + 历史拉取桩):输入区附件入口与
 * accept 落地、选择校验与 chip 呈现、发送携 files、历史 file 部件气泡
 * 呈现、附件失败状态事件呈现移除重试;编排语义见场景表(S-1~S-7)。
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

import { CHAT_ATTACHMENT_STATUS_PART } from "@/share/ai/chat-attachment-events";
import ChatThread from "@/feature/chat/presentation/components/ChatThread";
import chatMessages from "@/share/locales/zh-CN/chat.json";

const chatState = vi.hoisted(() => {
  const state = {
    messages: [] as Array<{
      id: string;
      role: string;
      parts: Array<{
        type: string;
        text?: string;
        mediaType?: string;
        filename?: string;
        status?: string;
      }>;
    }>,
    sendMessage: vi.fn(),
    setMessages: vi.fn(),
    status: "ready",
    error: null as unknown,
    regenerate: vi.fn(),
    onData: null as ((part: { type: string; data?: unknown }) => void) | null,
  };
  state.setMessages.mockImplementation((value: unknown) => {
    state.messages =
      typeof value === "function"
        ? (value as (prev: typeof state.messages) => typeof state.messages)(
            state.messages,
          )
        : (value as typeof state.messages);
  });
  return state;
});

const chatApi = vi.hoisted(() => ({
  fetchChatMessages: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

const classroomStoreMock = vi.hoisted(() => ({
  getState: vi.fn(() => ({
    flushForAiRound: vi.fn().mockResolvedValue(undefined),
    onClassroomChanged: vi.fn(),
  })),
}));

vi.mock("@ai-sdk/react", () => ({
  useChat: (options: { onData?: typeof chatState.onData }) => {
    chatState.onData = options?.onData ?? null;
    return chatState;
  },
}));

vi.mock("ai", () => ({
  DefaultChatTransport: vi.fn(),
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

afterEach(cleanup);

function renderThread(
  history?: unknown[],
  initialMessages?: typeof chatState.messages,
) {
  chatState.messages = initialMessages ?? [];
  chatApi.fetchChatMessages.mockResolvedValue({
    ok: true,
    data: {
      messages: history ?? [],
      usage: { usedTokens: 0 },
      contextLimit: null,
    },
  });
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

function rerenderThread(rerender: (ui: React.ReactElement) => void): void {
  rerender(
    <NextIntlClientProvider locale="zh-CN" messages={{ chat: chatMessages }}>
      <ChatThread target={{ agentId: "agt-1", sessionId: "s-1" }} />
    </NextIntlClientProvider>,
  );
}

async function selectFiles(files: Array<{ name: string; type: string }>) {
  const input = (await screen.findByLabelText("添加文件", {
    selector: "input[type=file]",
  })) as HTMLInputElement;
  Object.defineProperty(input, "files", {
    value: files.map(
      (file) => new File(["x".repeat(10)], file.name, { type: file.type }),
    ),
  });
  fireEvent.change(input);
}

describe("ChatThread 附件输入区", () => {
  it("输入区呈现附件按钮,文件输入 accept 与允许清单同源", async () => {
    renderThread();
    const input = (await screen.findByLabelText("添加文件", {
      selector: "input[type=file]",
    })) as HTMLInputElement;
    expect(input.accept).toBe(".doc,.docx,.md,.txt");
  });

  it("选择合法文件:chip 呈现文件名", async () => {
    renderThread();
    await selectFiles([{ name: "讲义.md", type: "text/markdown" }]);
    await waitFor(() => {
      expect(screen.getByText("讲义.md")).toBeDefined();
    });
  });

  it("选择不允许的扩展名:呈现扩展名文案且不进 chip", async () => {
    renderThread();
    await selectFiles([{ name: "讲义.pdf", type: "application/pdf" }]);
    await waitFor(() => {
      expect(
        screen.getByText("只支持 word、Markdown 和 txt 文件"),
      ).toBeDefined();
    });
    expect(screen.queryByText("讲义.pdf")).toBeNull();
  });

  it("发送:sendMessage 携文本与附件 files,chip 清空", async () => {
    renderThread();
    await selectFiles([{ name: "讲义.md", type: "text/markdown" }]);
    await waitFor(() => {
      expect(screen.getByText("讲义.md")).toBeDefined();
    });
    const textarea = screen.getByPlaceholderText("输入消息");
    fireEvent.change(textarea, { target: { value: "总结一下" } });
    fireEvent.click(screen.getByRole("button", { name: "发送" }));
    await waitFor(() => {
      expect(chatState.sendMessage).toHaveBeenCalledTimes(1);
    });
    const [message] = chatState.sendMessage.mock.calls[0]!;
    expect(message.text).toBe("总结一下");
    expect(message.files).toEqual([
      {
        type: "file",
        mediaType: "text/markdown",
        filename: "讲义.md",
        url: expect.stringContaining("data:text/markdown;base64,"),
      },
    ]);
  });
});

describe("ChatThread 附件呈现与失败态", () => {
  it("历史载入:用户气泡呈现附件文件名", async () => {
    const { rerender } = renderThread([
      {
        id: "m-1",
        role: "user",
        parts: [
          { type: "file", mediaType: "text/markdown", filename: "讲义.md" },
          { type: "text", text: "总结一下" },
        ],
      },
    ]);
    await waitFor(() => {
      expect(chatState.setMessages).toHaveBeenCalled();
    });
    rerenderThread(rerender);
    await waitFor(() => {
      expect(screen.getByText("讲义.md")).toBeDefined();
    });
  });

  it("附件失败状态事件:呈现失败文案与移除重试", async () => {
    const sentMessage = {
      id: "m-1",
      role: "user",
      parts: [
        {
          type: "file",
          mediaType: "application/msword",
          filename: "讲义.docx",
        },
        { type: "text", text: "总结一下" },
      ],
    };
    const { rerender } = renderThread([sentMessage], [sentMessage]);
    await waitFor(() => {
      expect(screen.getByText("讲义.docx")).toBeDefined();
    });
    chatState.onData?.({
      type: CHAT_ATTACHMENT_STATUS_PART,
      data: { failed: [{ filename: "讲义.docx", index: 0 }] },
    });
    rerenderThread(rerender);
    await waitFor(() => {
      expect(
        screen.getByText("这个文件无法读取,移除后重新附上再发送"),
      ).toBeDefined();
      expect(screen.getByRole("button", { name: "移除重试" })).toBeDefined();
    });
  });
});
