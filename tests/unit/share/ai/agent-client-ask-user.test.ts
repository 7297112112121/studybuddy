/**
 * agent-client AskUser 契约红靶(AXY-67,D-01/D-03~D-06;场景 S08-S11/S21):
 * 触发体附 client_builtin_tools 与稍后作答 metadata、答案回传/中断/状态
 * 端点组装、历史消息重建 data-ask-user 与稍后作答覆盖。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import type { AskUserQuestion } from "@/share/ai/ask-user";
import {
  getSessionStatus,
  interruptSession,
  listSessionMessages,
  readSessionAskUserState,
  resumeChatWithAskUserAnswer,
  triggerChat,
} from "@/share/ai/agent-client";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const questions: AskUserQuestion[] = [
  {
    question: "今天先学哪一块?",
    header: "学习内容",
    context: null,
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

const triggerPayload = {
  status: "started",
  session_id: "s-1",
  queue_item_id: null,
};

describe("triggerChat AskUser 扩展", () => {
  it("S21 触发体固定携带 client_builtin_tools=[AskUser]", async () => {
    const fetchMock = stubFetch(jsonResponse(triggerPayload));
    await triggerChat(
      {
        agentId: "a-1",
        sessionId: "s-1",
        text: "你好",
        senderName: "user",
        attachments: [],
      },
      "cookie-a=1",
    );
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.client_builtin_tools).toEqual(["AskUser"]);
  });

  it("S10 稍后作答答案写入主 user 消息 metadata.askUserLaterAnswer", async () => {
    const fetchMock = stubFetch(jsonResponse(triggerPayload));
    await triggerChat(
      {
        agentId: "a-1",
        sessionId: "s-1",
        text: "稍后作答:日历",
        senderName: "user",
        attachments: [],
        deferredAskUserAnswer: {
          replyId: "reply-1",
          toolCallId: "call-1",
          answers,
        },
      },
      "cookie-a=1",
    );
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.input[0].metadata.askUserLaterAnswer).toEqual({
      replyId: "reply-1",
      toolCallId: "call-1",
      answers,
    });
  });
});

describe("resumeChatWithAskUserAnswer 活跃答案回传", () => {
  it("S09 POST /chat/ 提交 ExternalExecutionResultEvent(name=AskUser, success, metadata)", async () => {
    const fetchMock = stubFetch(jsonResponse(triggerPayload));
    await resumeChatWithAskUserAnswer(
      {
        agentId: "a-1",
        sessionId: "s-1",
        replyId: "reply-1",
        toolCallId: "call-1",
        answers,
      },
      "cookie-a=1",
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/chat/");
    const body = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string);
    expect(body.agent_id).toBe("a-1");
    expect(body.session_id).toBe("s-1");
    expect(body.client_builtin_tools).toEqual(["AskUser"]);
    expect(body.input).toEqual({
      type: "EXTERNAL_EXECUTION_RESULT",
      reply_id: "reply-1",
      execution_results: [
        {
          type: "tool_result",
          id: "call-1",
          name: "AskUser",
          output: `${questions[0]!.question}\n日历`,
          state: "success",
          metadata: { answers },
        },
      ],
    });
  });
});

describe("interruptSession 与 getSessionStatus", () => {
  it("S11 POST /sessions/{id}/interrupt?agent_id= 202 受理;404 归 SESSION_MISSING", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 202 }));
    await interruptSession("a-1", "s-1", "cookie-a=1");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/interrupt?agent_id=a-1",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { cookie: "cookie-a=1" },
    });

    stubFetch(jsonResponse({ detail: "not found" }, 404));
    await expect(
      interruptSession("a-1", "s-1", "cookie-a=1"),
    ).rejects.toMatchObject({ code: AI_ERROR.SESSION_MISSING });
  });

  it("S11 GET /sessions/{id}/status?agent_id= 解析挂起态", async () => {
    const fetchMock = stubFetch(
      jsonResponse({ session_id: "s-1", status: "awaiting_external_result" }),
    );
    await expect(getSessionStatus("a-1", "s-1", "cookie-a=1")).resolves.toBe(
      "awaiting_external_result",
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/status?agent_id=a-1",
    );
  });
});

describe("会话历史 AskUser 重建", () => {
  const history = {
    messages: [
      {
        id: "reply-1",
        role: "assistant",
        name: "studybuddy",
        content: [
          {
            type: "tool_call",
            id: "call-1",
            name: "AskUser",
            input: JSON.stringify({ questions }),
            state: "submitted",
          },
        ],
        metadata: {},
      },
    ],
    event_cursor: null,
  };

  it("S08 挂起中的 AskUser tool_call 重建为 pending 卡片部件(无文本也保留)", async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () => jsonResponse(history));
    vi.stubGlobal("fetch", fetchMock);
    const views = await listSessionMessages("a-1", "s-1", "cookie-a=1");
    expect(views).toHaveLength(1);
    expect(views[0]?.parts).toContainEqual({
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "pending",
        questions,
        answers: null,
      },
    });

    const state = await readSessionAskUserState("a-1", "s-1", "cookie-a=1");
    expect(state).toEqual([
      {
        toolCallId: "call-1",
        replyId: "reply-1",
        questions,
        status: "pending",
        answers: null,
      },
    ]);
  });

  it("S09 tool_result success + metadata answers 重建为 answered", async () => {
    stubFetch(
      jsonResponse({
        messages: [
          {
            id: "reply-1",
            role: "assistant",
            name: "studybuddy",
            content: [
              {
                type: "tool_call",
                id: "call-1",
                name: "AskUser",
                input: JSON.stringify({ questions }),
                state: "finished",
              },
              {
                type: "tool_result",
                id: "call-1",
                name: "AskUser",
                output: "",
                state: "success",
                metadata: { answers },
              },
            ],
          },
        ],
      }),
    );
    const views = await listSessionMessages("a-1", "s-1", "cookie-a=1");
    expect(views[0]?.parts).toContainEqual({
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "answered",
        questions,
        answers,
      },
    });
  });

  it("S10 interrupted 重建为 deferred;后续 user 消息 askUserLaterAnswer 覆盖为 answered", async () => {
    stubFetch(
      jsonResponse({
        messages: [
          {
            id: "reply-1",
            role: "assistant",
            name: "studybuddy",
            content: [
              {
                type: "tool_call",
                id: "call-1",
                name: "AskUser",
                input: JSON.stringify({ questions }),
                state: "finished",
              },
              {
                type: "tool_result",
                id: "call-1",
                name: "AskUser",
                output: "",
                state: "interrupted",
              },
            ],
          },
        ],
      }),
    );
    const deferred = await listSessionMessages("a-1", "s-1", "cookie-a=1");
    expect(
      (deferred[0]?.parts[0] as { data?: { status?: string } }).data?.status,
    ).toBe("deferred");

    stubFetch(
      jsonResponse({
        messages: [
          {
            id: "reply-1",
            role: "assistant",
            name: "studybuddy",
            content: [
              {
                type: "tool_call",
                id: "call-1",
                name: "AskUser",
                input: JSON.stringify({ questions }),
                state: "finished",
              },
              {
                type: "tool_result",
                id: "call-1",
                name: "AskUser",
                output: "",
                state: "interrupted",
              },
            ],
          },
          {
            id: "u-2",
            role: "user",
            content: [{ type: "text", text: "稍后作答:日历" }],
            metadata: {
              askUserLaterAnswer: {
                replyId: "reply-1",
                toolCallId: "call-1",
                answers,
              },
            },
          },
        ],
      }),
    );
    const views = await listSessionMessages("a-1", "s-1", "cookie-a=1");
    expect(views[0]?.parts).toContainEqual({
      type: "data-ask-user",
      id: "call-1",
      data: {
        toolCallId: "call-1",
        replyId: "reply-1",
        status: "answered",
        questions,
        answers,
      },
    });
  });
});
