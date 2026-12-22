/**
 * AXY-59 观测页前端交互测试：mock 请求层（单测纪律分层边界），真实
 * store 与组件；覆盖空态、会话列表与同页调用记录、完整输入输出分类、
 * 缺失提示、长内容展开与加载失败重试。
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
import type { ReactElement } from "react";

const { fetchObservabilitySessionsMock, fetchObservabilitySessionCallsMock } =
  vi.hoisted(() => ({
    fetchObservabilitySessionsMock: vi.fn(),
    fetchObservabilitySessionCallsMock: vi.fn(),
  }));

vi.mock("@/feature/observability/requests", () => ({
  fetchObservabilitySessions: fetchObservabilitySessionsMock,
  fetchObservabilitySessionCalls: fetchObservabilitySessionCallsMock,
}));

import adminMessages from "@/share/locales/zh-CN/admin.json";
import { useObservabilityStore } from "@/feature/observability/presentation/store";
import ObservabilityPageClient from "@/feature/observability/presentation/components/ObservabilityPageClient";
import ObservabilityCallCard from "@/feature/observability/presentation/components/ObservabilityCallCard";
import ObservabilitySnapshotBlock from "@/feature/observability/presentation/components/ObservabilitySnapshotBlock";
import type {
  ModelCallRecordView,
  ObservabilitySessionCallsView,
  ObservabilitySessionView,
} from "@/feature/observability/validation";

function renderWithIntl(ui: ReactElement) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      {ui}
    </NextIntlClientProvider>,
  );
}

function sessionOf(
  overrides: Partial<ObservabilitySessionView> = {},
): ObservabilitySessionView {
  return {
    id: "session-1",
    source: "chat",
    userId: "user-1",
    userName: "小明",
    agentId: "agent-1",
    lastCallAt: "2026-12-22T10:00:03.000Z",
    ...overrides,
  };
}

function callOf(
  overrides: Partial<ModelCallRecordView> = {},
): ModelCallRecordView {
  return {
    id: "call-row-1",
    callId: "call-1",
    sequence: 1,
    model: "deepseek-chat",
    status: "complete",
    missingParts: [],
    startedAt: "2026-12-22T10:00:00.000Z",
    completedAt: "2026-12-22T10:00:03.000Z",
    input: {
      messages: [
        {
          role: "system",
          blocks: [{ type: "text", text: "你是学习助手" }],
        },
        {
          role: "user",
          blocks: [{ type: "text", text: "什么是导数？" }],
        },
      ],
      toolDefinitions: [],
    },
    output: {
      blocks: [{ type: "text", text: "导数是函数的变化率。" }],
      finishReason: "completed",
    },
    ...overrides,
  };
}

function callsViewOf(
  session: ObservabilitySessionView,
  calls: ModelCallRecordView[] = [callOf()],
): ObservabilitySessionCallsView {
  return { session, calls };
}

beforeEach(() => {
  fetchObservabilitySessionsMock.mockReset();
  fetchObservabilitySessionCallsMock.mockReset();
  useObservabilityStore.setState({
    sessions: [],
    sessionsStatus: "idle",
    selectedSessionId: null,
    sessionCalls: null,
    callsStatus: "idle",
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("观测页会话列表（AC-1 / AC-5）", () => {
  it("无任何模型调用记录时展示空态说明而非错误", async () => {
    fetchObservabilitySessionsMock.mockResolvedValue({ ok: true, data: [] });

    renderWithIntl(<ObservabilityPageClient />);

    expect(await screen.findByText("暂无模型调用记录")).toBeInTheDocument();
    expect(fetchObservabilitySessionsMock).toHaveBeenCalledTimes(1);
  });

  it("展示对话/简答批改/长期记忆提取三类来源、对应用户与最近时间", async () => {
    fetchObservabilitySessionsMock.mockResolvedValue({
      ok: true,
      data: [
        sessionOf({ id: "s1", source: "chat", userName: "小明" }),
        sessionOf({
          id: "s2",
          source: "grading",
          userId: "user-2",
          userName: "小红",
        }),
        sessionOf({
          id: "s3",
          source: "memory",
          userId: "user-3",
          userName: null,
          agentId: null,
        }),
      ],
    });

    renderWithIntl(<ObservabilityPageClient />);

    expect(await screen.findByText("对话")).toBeInTheDocument();
    expect(screen.getByText("简答批改")).toBeInTheDocument();
    expect(screen.getByText("长期记忆提取")).toBeInTheDocument();
    expect(screen.getByText("小明")).toBeInTheDocument();
    expect(screen.getByText("小红")).toBeInTheDocument();
    expect(screen.getByText("user-3")).toBeInTheDocument();
    expect(screen.getAllByText(/2026/).length).toBeGreaterThan(0);
  });
});

describe("会话内模型调用记录（AC-2 / AC-3）", () => {
  it("选中会话后同页加载并按时间顺序展示全部调用记录", async () => {
    const session = sessionOf({ id: "s1", source: "chat", userName: "小明" });
    const first = callOf({
      id: "row-1",
      callId: "call-1",
      sequence: 1,
      startedAt: "2026-12-22T10:00:00.000Z",
    });
    const second = callOf({
      id: "row-2",
      callId: "call-2",
      sequence: 2,
      startedAt: "2026-12-22T10:00:05.000Z",
      model: "deepseek-reasoner",
    });
    fetchObservabilitySessionsMock.mockResolvedValue({
      ok: true,
      data: [session],
    });
    fetchObservabilitySessionCallsMock.mockResolvedValue({
      ok: true,
      data: callsViewOf(session, [first, second]),
    });

    renderWithIntl(<ObservabilityPageClient />);

    fireEvent.click(await screen.findByRole("button", { name: /小明/ }));

    await waitFor(() =>
      expect(fetchObservabilitySessionCallsMock).toHaveBeenCalledWith("s1"),
    );
    expect(await screen.findByText("deepseek-chat")).toBeInTheDocument();
    expect(screen.getByText("deepseek-reasoner")).toBeInTheDocument();
  });

  it("分类呈现输入与输出全部内容并显式提示缺失项", () => {
    const call = callOf({
      status: "incomplete",
      missingParts: ["finishReason"],
      input: {
        messages: [
          {
            role: "system",
            blocks: [{ type: "text", text: "系统设定内容" }],
          },
          {
            role: "user",
            blocks: [{ type: "text", text: "历史问题" }],
          },
          {
            role: "assistant",
            blocks: [
              { type: "thinking", text: "历史思考" },
              {
                type: "tool_call",
                id: "tc-1",
                name: "search",
                input: '{"q":"导数"}',
              },
            ],
          },
          {
            role: "user",
            blocks: [
              {
                type: "tool_result",
                toolCallId: "tc-1",
                name: "search",
                content: "工具结果内容",
              },
            ],
          },
        ],
        toolDefinitions: [
          {
            name: "search",
            description: "搜索",
            parameters: { type: "object" },
          },
        ],
      },
      output: {
        blocks: [
          { type: "thinking", text: "输出思考内容" },
          { type: "text", text: "输出文本内容" },
          { type: "tool_call", id: "tc-2", name: "calc", input: "{}" },
        ],
        finishReason: null,
      },
    });

    renderWithIntl(<ObservabilityCallCard call={call} />);

    expect(screen.getByText("系统设定")).toBeInTheDocument();
    expect(screen.getByText("历史消息")).toBeInTheDocument();
    expect(screen.getByText("工具定义")).toBeInTheDocument();
    expect(screen.getByText("思考内容")).toBeInTheDocument();
    expect(screen.getByText("工具调用")).toBeInTheDocument();
    expect(screen.getByText("工具结果")).toBeInTheDocument();
    expect(screen.getByText("输出思考")).toBeInTheDocument();
    expect(screen.getByText("输出文本")).toBeInTheDocument();
    expect(screen.getByText("输出工具调用")).toBeInTheDocument();
    expect(screen.getByText("结束原因")).toBeInTheDocument();
    expect(screen.getByText("未采集到")).toBeInTheDocument();
    expect(screen.getByText("不完整")).toBeInTheDocument();
  });
});

describe("长内容与失败态（AC-4 / 读取异常）", () => {
  it("长内容可通过展开控件查看完整文本且不静默截断", () => {
    const longText = "这是一段很长的模型输出内容。".repeat(80);

    renderWithIntl(
      <ObservabilitySnapshotBlock title="输出文本" content={longText} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "展开" }));

    expect(screen.getByText(longText)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "收起" })).toBeInTheDocument();
  });

  it("会话列表加载失败时提示失败并支持重试", async () => {
    fetchObservabilitySessionsMock
      .mockResolvedValueOnce({ ok: false, error: "LOAD_FAILED" })
      .mockResolvedValueOnce({ ok: true, data: [] });

    renderWithIntl(<ObservabilityPageClient />);

    expect(await screen.findByText("加载失败")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    await waitFor(() =>
      expect(fetchObservabilitySessionsMock).toHaveBeenCalledTimes(2),
    );
    expect(await screen.findAllByText("暂无模型调用记录")).not.toHaveLength(0);
  });

  it("会话已被清理时展示不存在提示", async () => {
    const session = sessionOf({ id: "s1" });
    fetchObservabilitySessionsMock.mockResolvedValue({
      ok: true,
      data: [session],
    });
    fetchObservabilitySessionCallsMock.mockResolvedValue({
      ok: false,
      error: "NOT_FOUND",
    });

    renderWithIntl(<ObservabilityPageClient />);

    fireEvent.click(await screen.findByRole("button", { name: /小明/ }));

    expect(
      await screen.findByText("会话已不存在或已过期清理"),
    ).toBeInTheDocument();
  });
});
