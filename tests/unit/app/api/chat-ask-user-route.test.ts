/**
 * AskUser 活跃答案回传与挂起中断端点红靶(AXY-67,D-03/D-04;场景
 * S09/S11/S22-S25):契约切面真实现 + 会话桩;agent-client 与流转换桩,
 * 断言失败臂错误码与成功臂接线。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { AuthSession } from "@/feature/auth";
import { getCurrentSession } from "@/feature/auth";
import { AI_ERROR } from "@/share/ai/error";
import {
  getSessionEventCursor,
  getSessionStatus,
  interruptSession,
  readSessionAskUserState,
  resumeChatWithAskUserAnswer,
  subscribeSessionStream,
} from "@/share/ai/agent-client";
import { createChatUiMessageStream } from "@/share/ai/chat-stream";
import { POST as postAskUser } from "@/app/api/chat/ask-user/route";
import { POST as postInterrupt } from "@/app/api/chat/interrupt/route";

vi.mock("@/feature/auth", () => ({ getCurrentSession: vi.fn() }));
vi.mock("@/share/ai/agent-client", () => ({
  getSessionEventCursor: vi.fn(),
  getSessionStatus: vi.fn(),
  interruptSession: vi.fn(),
  readSessionAskUserState: vi.fn(),
  resumeChatWithAskUserAnswer: vi.fn(),
  subscribeSessionStream: vi.fn(),
}));
vi.mock("@/share/ai/chat-stream", () => ({
  createChatUiMessageStream: vi.fn(),
}));
vi.mock("ai", () => ({
  createUIMessageStream: vi.fn(({ execute }) => {
    void execute({ writer: { write: vi.fn(), merge: vi.fn() } });
    return new ReadableStream({
      start(controller) {
        controller.close();
      },
    });
  }),
  createUIMessageStreamResponse: vi.fn(({ stream }) => new Response(stream)),
}));

const session: AuthSession = {
  user: { id: "user-1", name: "tester", username: "tester", role: "user" },
  session: {
    id: "sess-1",
    userId: "user-1",
    expiresAt: new Date("2027-01-01T00:00:00Z"),
  },
};

const questions = [
  {
    question: "今天先学哪一块?",
    header: "学习内容",
    options: [
      { label: "日历", description: "日程与计划" },
      { label: "题库", description: "刷题与错题" },
    ],
    multi_select: false,
  },
];

const answers = [
  { question: questions[0]!.question, selected: ["日历"], other: null },
];

const pendingInvocation = {
  toolCallId: "call-1",
  replyId: "reply-1",
  questions,
  status: "pending" as const,
  answers: null,
};

function jsonRequest(url: string, body: unknown): Request {
  return new Request(`http://localhost${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.mocked(getCurrentSession).mockReset().mockResolvedValue(session);
  vi.mocked(getSessionStatus).mockReset().mockResolvedValue("idle");
  vi.mocked(readSessionAskUserState).mockReset().mockResolvedValue([]);
  vi.mocked(interruptSession).mockReset().mockResolvedValue(undefined);
  vi.mocked(resumeChatWithAskUserAnswer).mockReset().mockResolvedValue();
  vi.mocked(getSessionEventCursor).mockReset().mockResolvedValue("cursor-1");
  vi.mocked(subscribeSessionStream)
    .mockReset()
    .mockResolvedValue(new ReadableStream());
  vi.mocked(createChatUiMessageStream)
    .mockReset()
    .mockReturnValue(new ReadableStream() as never);
});

describe("POST /api/chat/ask-user", () => {
  it("S09 挂起态合法答案:回传结果并返回续流响应", async () => {
    vi.mocked(getSessionStatus).mockResolvedValue("awaiting_external_result");
    vi.mocked(readSessionAskUserState).mockResolvedValue([pendingInvocation]);

    const response = await postAskUser(
      jsonRequest("/api/chat/ask-user", {
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      }),
    );

    expect(response.status).toBe(200);
    expect(resumeChatWithAskUserAnswer).toHaveBeenCalledWith(
      {
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      },
      expect.any(String),
    );
    expect(createChatUiMessageStream).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        askUserInvocations: [
          { toolCallId: "call-1", replyId: "reply-1", questions },
        ],
      }),
    );
  });

  it("S22 答案未通过逐题校验:400 ASK_USER_INVALID 且不回传框架", async () => {
    vi.mocked(getSessionStatus).mockResolvedValue("awaiting_external_result");
    vi.mocked(readSessionAskUserState).mockResolvedValue([pendingInvocation]);

    const response = await postAskUser(
      jsonRequest("/api/chat/ask-user", {
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers: [
          { question: questions[0]!.question, selected: [], other: null },
        ],
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: AI_ERROR.ASK_USER_INVALID,
    });
    expect(resumeChatWithAskUserAnswer).not.toHaveBeenCalled();
  });

  it("S23 会话非挂起态:409 ASK_USER_NOT_PENDING 且不回传框架", async () => {
    const response = await postAskUser(
      jsonRequest("/api/chat/ask-user", {
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      }),
    );
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: AI_ERROR.ASK_USER_NOT_PENDING,
    });
    expect(resumeChatWithAskUserAnswer).not.toHaveBeenCalled();
  });

  it("S24 提问不存在/不属于当前会话或回复:404 ASK_USER_NOT_FOUND", async () => {
    vi.mocked(getSessionStatus).mockResolvedValue("awaiting_external_result");
    vi.mocked(readSessionAskUserState).mockResolvedValue([
      { ...pendingInvocation, replyId: "reply-old" },
    ]);
    const response = await postAskUser(
      jsonRequest("/api/chat/ask-user", {
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      }),
    );
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: AI_ERROR.ASK_USER_NOT_FOUND,
    });
  });
});

describe("POST /api/chat/interrupt", () => {
  it("S11 非挂起态:不调用框架中断,返回 interrupted=false", async () => {
    vi.mocked(getSessionStatus).mockResolvedValue("idle");
    const response = await postInterrupt(
      jsonRequest("/api/chat/interrupt", {
        agentId: "a-1",
        sessionId: "s-1",
      }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: { interrupted: false, toolCallIds: [] },
    });
    expect(interruptSession).not.toHaveBeenCalled();
  });

  it("S11 挂起态:调用框架中断并等待非挂起,返回被中断的 AskUser tool_call", async () => {
    vi.mocked(getSessionStatus)
      .mockResolvedValueOnce("awaiting_external_result")
      .mockResolvedValue("idle");
    vi.mocked(readSessionAskUserState).mockResolvedValue([pendingInvocation]);

    const response = await postInterrupt(
      jsonRequest("/api/chat/interrupt", {
        agentId: "a-1",
        sessionId: "s-1",
      }),
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: { interrupted: true, toolCallIds: ["call-1"] },
    });
    expect(interruptSession).toHaveBeenCalledWith(
      "a-1",
      "s-1",
      expect.any(String),
    );
  });

  it("S25 框架中断失败:503 ASK_USER_INTERRUPT_FAILED", async () => {
    vi.mocked(getSessionStatus).mockResolvedValueOnce(
      "awaiting_external_result",
    );
    vi.mocked(interruptSession).mockRejectedValue(new Error("boom"));
    const response = await postInterrupt(
      jsonRequest("/api/chat/interrupt", {
        agentId: "a-1",
        sessionId: "s-1",
      }),
    );
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({
      ok: false,
      error: AI_ERROR.ASK_USER_INTERRUPT_FAILED,
    });
  });
});
