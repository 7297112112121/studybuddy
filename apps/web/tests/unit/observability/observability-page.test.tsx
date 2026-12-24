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

const {
  fetchObservabilitySessionsMock,
  fetchObservabilitySessionCallsMock,
  fetchObservabilityUsageSummaryMock,
} = vi.hoisted(() => ({
  fetchObservabilitySessionsMock: vi.fn(),
  fetchObservabilitySessionCallsMock: vi.fn(),
  fetchObservabilityUsageSummaryMock: vi.fn(),
}));

vi.mock("@/feature/observability/requests", () => ({
  fetchObservabilitySessions: fetchObservabilitySessionsMock,
  fetchObservabilitySessionCalls: fetchObservabilitySessionCallsMock,
  fetchObservabilityUsageSummary: fetchObservabilityUsageSummaryMock,
}));

import adminMessages from "@/share/locales/zh-CN/admin.json";
import { useObservabilityStore } from "@/feature/observability/presentation/store";
import ObservabilityPageClient from "@/feature/observability/presentation/components/ObservabilityPageClient";
import ObservabilityCallCard from "@/feature/observability/presentation/components/ObservabilityCallCard";
import ObservabilitySnapshotBlock from "@/feature/observability/presentation/components/ObservabilitySnapshotBlock";
import ObservabilityUsageSummary from "@/feature/observability/presentation/components/ObservabilityUsageSummary";
import type {
  ModelCallRecordView,
  ObservabilitySessionCallsView,
  ObservabilitySessionView,
  ObservabilityUsageSummary as ObservabilityUsageSummaryData,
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
    inputTokens: null,
    outputTokens: null,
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

const EMPTY_USAGE_SUMMARY: ObservabilityUsageSummaryData = {
  bySource: [
    {
      source: "chat",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      countedCalls: 0,
      uncountedCalls: 0,
    },
    {
      source: "grading",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      countedCalls: 0,
      uncountedCalls: 0,
    },
    {
      source: "memory",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      countedCalls: 0,
      uncountedCalls: 0,
    },
  ],
  byModel: [],
};

const USAGE_SUMMARY: ObservabilityUsageSummaryData = {
  bySource: [
    {
      source: "chat",
      inputTokens: 160,
      outputTokens: 100,
      totalTokens: 260,
      countedCalls: 2,
      uncountedCalls: 1,
    },
    {
      source: "grading",
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
      countedCalls: 1,
      uncountedCalls: 0,
    },
    {
      source: "memory",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      countedCalls: 0,
      uncountedCalls: 0,
    },
  ],
  byModel: [
    {
      model: "deepseek-chat",
      inputTokens: 120,
      outputTokens: 80,
      totalTokens: 200,
      countedCalls: 1,
      uncountedCalls: 0,
    },
    {
      model: "deepseek-reasoner",
      inputTokens: 50,
      outputTokens: 25,
      totalTokens: 75,
      countedCalls: 2,
      uncountedCalls: 2,
    },
  ],
};

beforeEach(() => {
  fetchObservabilitySessionsMock.mockReset();
  fetchObservabilitySessionCallsMock.mockReset();
  fetchObservabilityUsageSummaryMock.mockReset();
  fetchObservabilityUsageSummaryMock.mockResolvedValue({
    ok: true,
    data: EMPTY_USAGE_SUMMARY,
  });
  useObservabilityStore.setState({
    sessions: [],
    sessionsStatus: "idle",
    selectedSessionId: null,
    sessionCalls: null,
    callsStatus: "idle",
    usageSummary: null,
    usageStatus: "idle",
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

describe("调用记录用量展示（AC-1 / AC-3）", () => {
  it("展示本次调用的输入用量、输出用量与合计", () => {
    renderWithIntl(
      <ObservabilityCallCard
        call={callOf({ inputTokens: 120, outputTokens: 80 })}
      />,
    );

    expect(screen.getByText("输入用量")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("输出用量")).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument();
    expect(screen.getByText("合计")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();
  });

  it("输入或输出用量缺失时对应值与合计均显示未提供而非 0", () => {
    renderWithIntl(<ObservabilityCallCard call={callOf()} />);

    expect(screen.getAllByText("未提供")).toHaveLength(3);
  });

  it("仅一侧用量缺失时该侧与合计显示未提供", () => {
    renderWithIntl(
      <ObservabilityCallCard
        call={callOf({ inputTokens: 120, outputTokens: null })}
      />,
    );

    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getAllByText("未提供")).toHaveLength(2);
  });
});

describe("用量汇总区（AC-2 / AC-3 / AC-4）", () => {
  it("按来源与按模型两组独立展示输入、输出、合计与未计入说明", () => {
    renderWithIntl(
      <ObservabilityUsageSummary
        summary={USAGE_SUMMARY}
        status="ready"
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("按来源汇总")).toBeInTheDocument();
    expect(screen.getByText("按模型汇总")).toBeInTheDocument();
    expect(screen.getByText("对话")).toBeInTheDocument();
    expect(screen.getByText("简答批改")).toBeInTheDocument();
    expect(screen.getByText("长期记忆提取")).toBeInTheDocument();
    expect(screen.getByText("deepseek-chat")).toBeInTheDocument();
    expect(screen.getByText("deepseek-reasoner")).toBeInTheDocument();
    expect(screen.getByText("160")).toBeInTheDocument();
    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.getByText("260")).toBeInTheDocument();
    expect(screen.getByText("10")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("15")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(screen.getByText("80")).toBeInTheDocument();
    expect(screen.getByText("200")).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument();
    expect(screen.getByText("25")).toBeInTheDocument();
    expect(screen.getByText("75")).toBeInTheDocument();
    expect(screen.getByText("未计入 1 条未提供用量的调用")).toBeInTheDocument();
    expect(screen.getByText("未计入 2 条未提供用量的调用")).toBeInTheDocument();
  });

  it("无任何用量记录时展示空态说明", () => {
    renderWithIntl(
      <ObservabilityUsageSummary
        summary={EMPTY_USAGE_SUMMARY}
        status="ready"
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("暂无用量汇总")).toBeInTheDocument();
    expect(screen.queryByText("NaN")).not.toBeInTheDocument();
  });

  it("加载中展示加载提示", () => {
    renderWithIntl(
      <ObservabilityUsageSummary
        summary={null}
        status="loading"
        onRetry={vi.fn()}
      />,
    );

    expect(screen.getByText("加载中")).toBeInTheDocument();
  });

  it("加载失败时提示失败并可重试", () => {
    const onRetry = vi.fn();
    renderWithIntl(
      <ObservabilityUsageSummary
        summary={null}
        status="error"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByText("加载失败")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("页面用量汇总集成（AC-2 / AC-3 / AC-4）", () => {
  it("打开观测页时加载并在页面展示用量汇总", async () => {
    fetchObservabilitySessionsMock.mockResolvedValue({ ok: true, data: [] });
    fetchObservabilityUsageSummaryMock.mockResolvedValue({
      ok: true,
      data: USAGE_SUMMARY,
    });

    renderWithIntl(<ObservabilityPageClient />);

    await waitFor(() =>
      expect(fetchObservabilityUsageSummaryMock).toHaveBeenCalledTimes(1),
    );
    expect(await screen.findByText("按来源汇总")).toBeInTheDocument();
  });

  it("用量汇总加载失败后可通过重试恢复", async () => {
    fetchObservabilitySessionsMock.mockResolvedValue({ ok: true, data: [] });
    fetchObservabilityUsageSummaryMock
      .mockResolvedValueOnce({ ok: false, error: "LOAD_FAILED" })
      .mockResolvedValueOnce({ ok: true, data: USAGE_SUMMARY });

    renderWithIntl(<ObservabilityPageClient />);

    expect(await screen.findByText("加载失败")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    await waitFor(() =>
      expect(fetchObservabilityUsageSummaryMock).toHaveBeenCalledTimes(2),
    );
    expect(await screen.findByText("按来源汇总")).toBeInTheDocument();
  });
});
