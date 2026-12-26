/**
 * chat 域端点测试(src/app/api/chat/):agents/sessions 读端点与触发
 * 流式端点——会话守卫走契约切面真实现(桩 getCurrentSession),python
 * 半边与流转换全桩,断言 JSON 失败臂与流式成功臂接线。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import type { ChatMessageView } from "@/feature/chat/validation";
import { getCurrentSession, type AuthSession } from "@/feature/auth";
import { API_ERROR, ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import {
  chatCreateSession,
  getSessionEventCursor,
  listAgents,
  listSessionMessages,
  listSessions,
  readSessionAskUserState,
  subscribeSessionStream,
  triggerChat,
} from "@/share/ai/agent-client";
import {
  getAgentModelConfig,
  getChatSessionModelConfig,
} from "@/feature/model-config/application/usecases/queries";
import {
  getChatContextUsage,
  recordChatModelCallUsage,
} from "@/feature/chat/application/usecases/context-usage";
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { listAgentPreviews } from "@/feature/chat/application/usecases/previews";
import { ensureSessionModelConfig } from "@/feature/chat/application/usecases/session-config-sync";
import { createChatUiMessageStream } from "@/share/ai/chat-stream";
import { GET as getAgents } from "@/app/api/chat/agents/route";
import { GET as getPreviews } from "@/app/api/chat/previews/route";
import { GET as getMessages } from "@/app/api/chat/messages/route";
import { GET as getSessions } from "@/app/api/chat/sessions/route";
import { POST as postSessions } from "@/app/api/chat/sessions/route";
import { POST as postChat } from "@/app/api/chat/route";

vi.mock("@/feature/auth", () => ({ getCurrentSession: vi.fn() }));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("@/share/ai/agent-client", () => ({
  chatCreateSession: vi.fn(),
  getSessionEventCursor: vi.fn(),
  listAgents: vi.fn(),
  listSessionMessages: vi.fn(),
  listSessions: vi.fn(),
  readSessionAskUserState: vi.fn(),
  subscribeSessionStream: vi.fn(),
  triggerChat: vi.fn(),
}));
vi.mock("@/feature/model-config/application/usecases/queries", () => ({
  getChatSessionModelConfig: vi.fn(),
  getAgentModelConfig: vi.fn(),
}));
vi.mock("@/feature/chat/application/usecases/context-usage", () => ({
  recordChatModelCallUsage: vi.fn(),
  getChatContextUsage: vi.fn(),
}));
vi.mock("@/feature/agent-publish/application/usecases/queries", () => ({
  listAgentPublishStates: vi.fn(),
}));
vi.mock("@/feature/chat/application/usecases/previews", () => ({
  listAgentPreviews: vi.fn(),
}));
vi.mock("@/feature/chat/application/usecases/session-config-sync", () => ({
  ensureSessionModelConfig: vi.fn(),
  compareSessionConfig: vi.fn(),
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

beforeEach(() => {
  vi.mocked(getCurrentSession).mockReset().mockResolvedValue(session);
  vi.mocked(logger.error).mockClear();
  vi.mocked(chatCreateSession).mockReset();
  vi.mocked(getChatSessionModelConfig).mockReset();
  vi.mocked(getAgentModelConfig).mockReset().mockResolvedValue(null);
  vi.mocked(recordChatModelCallUsage).mockReset();
  vi.mocked(getChatContextUsage).mockReset().mockResolvedValue(null);
  // 发布状态清单仅 agt-1 已发布:AXY-31 缺行按未发布,agents 断言仅命中该行
  vi.mocked(listAgentPublishStates)
    .mockReset()
    .mockResolvedValue([{ agentId: "agt-1", published: true }]);
  vi.mocked(listAgentPreviews).mockReset();
  vi.mocked(listAgents).mockReset();
  vi.mocked(listSessions).mockReset();
  vi.mocked(getSessionEventCursor).mockReset();
  vi.mocked(listSessionMessages).mockReset();
  vi.mocked(subscribeSessionStream).mockReset();
  vi.mocked(readSessionAskUserState).mockReset();
  vi.mocked(triggerChat).mockReset();
  vi.mocked(createChatUiMessageStream).mockReset();
  // AXY-62 发送前收敛接线随路由进入本测试 mock 面:默认已一致跳过,
  // 各用例如需滞后臂自行改写
  vi.mocked(ensureSessionModelConfig)
    .mockReset()
    .mockResolvedValue("already-in-sync");
});

describe("GET /api/chat/agents", () => {
  it("会话在场 → ok 臂携带 agent 摘要载荷", async () => {
    vi.mocked(listAgents).mockResolvedValue([
      {
        id: "agt-1",
        name: "student-buddy",
        createdAt: "2026-12-01T08:00:00.000000",
      },
    ]);
    const request = new Request("http://localhost/api/chat/agents", {
      headers: { cookie: "c=1" },
    });

    const response = await getAgents(request);
    const payload = await response.json();

    expect(listAgents).toHaveBeenCalledWith("c=1");
    expect(payload).toEqual({
      ok: true,
      data: [
        {
          id: "agt-1",
          name: "student-buddy",
          createdAt: "2026-12-01T08:00:00.000000",
        },
      ],
    });
  });

  it("无会话 → 未授权(UNAUTHORIZED)", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue(null);
    const request = new Request("http://localhost/api/chat/agents");

    const response = await getAgents(request);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
  });
});

describe("GET /api/chat/previews", () => {
  it("会话在场 → ok 臂携带预览聚合载荷", async () => {
    const agents = [
      {
        id: "agt-1",
        name: "student-buddy",
        createdAt: "2026-12-01T08:00:00.000000",
      },
    ];
    const previews = [
      { agentId: "agt-1", preview: "你好", updatedAt: "2026-12-19T09:00:00Z" },
    ];
    // 可见性走真 listVisibleAgents(依赖已桩:listAgents + 发布状态缺省仅 agt-1)
    vi.mocked(listAgents).mockResolvedValue(agents);
    vi.mocked(listAgentPreviews).mockResolvedValue(previews);
    const request = new Request("http://localhost/api/chat/previews", {
      headers: { cookie: "c=1" },
    });

    const response = await getPreviews(request);
    const payload = await response.json();

    expect(listAgents).toHaveBeenCalledWith("c=1");
    expect(listAgentPreviews).toHaveBeenCalledWith(agents, "c=1");
    expect(payload).toEqual({ ok: true, data: previews });
  });

  it("无会话 → 未授权(UNAUTHORIZED)", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue(null);
    const request = new Request("http://localhost/api/chat/previews");

    const response = await getPreviews(request);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
  });
});

describe("GET /api/chat/sessions", () => {
  it("agentId 查询在场 → ok 臂携带会话摘要载荷", async () => {
    vi.mocked(listSessions).mockResolvedValue([
      {
        id: "s-1",
        name: null,
        isRunning: false,
        updatedAt: "2026-12-01T08:00:00Z",
      },
    ]);
    const request = new Request(
      "http://localhost/api/chat/sessions?agentId=agt-1",
      { headers: { cookie: "c=1" } },
    );

    const response = await getSessions(request);
    const payload = await response.json();

    expect(listSessions).toHaveBeenCalledWith("agt-1", "c=1");
    expect(payload).toEqual({
      ok: true,
      data: [
        {
          id: "s-1",
          name: null,
          isRunning: false,
          updatedAt: "2026-12-01T08:00:00Z",
        },
      ],
    });
  });

  it("agentId 缺失 → 输入无效(INVALID_INPUT)带字段级错误", async () => {
    const request = new Request("http://localhost/api/chat/sessions", {
      headers: { cookie: "c=1" },
    });

    const response = await getSessions(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { agentId: expect.any(String) },
    });
  });
});

describe("POST /api/chat/sessions 会话创建", () => {
  function postRequest(body: unknown): Request {
    return new Request("http://localhost/api/chat/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  it("绑定在场 → 模型配置透传装配,ok 臂携带会话 id 且执行开头提示词装配", async () => {
    vi.mocked(getChatSessionModelConfig).mockResolvedValue({
      id: "cfg-1",
      name: "deepseek-主力",
      providerType: "deepseek_credential",
      model: "deepseek-chat",
      credentialId: "cred-1",
      baseUrl: null,
      contextLimit: null,
      createdAt: "2026-12-07T10:00:00.000Z",
      updatedAt: "2026-12-07T10:00:00.000Z",
    });
    vi.mocked(chatCreateSession).mockResolvedValue({ id: "s-new-1" });

    const response = await postSessions(postRequest({ agentId: "agt-1" }));
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: { id: "s-new-1" } });
    expect(getChatSessionModelConfig).toHaveBeenCalledWith("agt-1");
    expect(chatCreateSession).toHaveBeenCalledWith(
      "agt-1",
      expect.objectContaining({
        providerType: "deepseek_credential",
        credentialId: "cred-1",
        model: "deepseek-chat",
      }),
      expect.anything(),
    );
  });

  it("绑定缺失 → 模型未配置契约码(AI_MODEL_MISSING)且不触达下游", async () => {
    vi.mocked(getChatSessionModelConfig).mockResolvedValue(null);

    const response = await postSessions(postRequest({ agentId: "agt-x" }));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.MODEL_MISSING });
    expect(chatCreateSession).not.toHaveBeenCalled();
  });

  it("无会话 → 未授权(UNAUTHORIZED)", async () => {
    vi.mocked(getCurrentSession).mockReset().mockResolvedValue(null);

    const response = await postSessions(postRequest({ agentId: "agt-1" }));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
    expect(getChatSessionModelConfig).not.toHaveBeenCalled();
  });
});

describe("GET /api/chat/messages 会话历史", () => {
  const history: ChatMessageView[] = [
    { id: "m-1", role: "user", parts: [{ type: "text", text: "你好" }] },
  ];

  it("查询在场 → ok 臂携带 UI message 视图载荷,limit 默认 10", async () => {
    vi.mocked(listSessionMessages).mockResolvedValue(history);
    const request = new Request(
      "http://localhost/api/chat/messages?agentId=agt-1&sessionId=s-1",
      { headers: { cookie: "c=1" } },
    );

    const response = await getMessages(request);
    const payload = await response.json();

    expect(listSessionMessages).toHaveBeenCalledWith("agt-1", "s-1", "c=1", {
      limit: 10,
    });
    expect(payload).toEqual({
      ok: true,
      data: {
        messages: history,
        usage: { usedTokens: 0 },
        contextLimit: null,
      },
    });
  });

  it("limit 查询透传加工层", async () => {
    vi.mocked(listSessionMessages).mockResolvedValue([]);
    const request = new Request(
      "http://localhost/api/chat/messages?agentId=agt-1&sessionId=s-1&limit=25",
      { headers: { cookie: "c=1" } },
    );

    await getMessages(request);

    expect(listSessionMessages).toHaveBeenCalledWith("agt-1", "s-1", "c=1", {
      limit: 25,
    });
  });

  it("sessionId 缺失 → 输入无效(INVALID_INPUT)带字段级错误", async () => {
    const request = new Request(
      "http://localhost/api/chat/messages?agentId=agt-1",
      { headers: { cookie: "c=1" } },
    );

    const response = await getMessages(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { sessionId: expect.any(String) },
    });
  });

  it("无会话 → 未授权(UNAUTHORIZED)", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue(null);
    const request = new Request(
      "http://localhost/api/chat/messages?agentId=agt-1&sessionId=s-1",
    );

    const response = await getMessages(request);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
  });

  it("python 会话缺失契约码透传失败臂,状态 404", async () => {
    vi.mocked(listSessionMessages).mockRejectedValue(
      new ApiError(AI_ERROR.SESSION_MISSING),
    );
    const request = new Request(
      "http://localhost/api/chat/messages?agentId=agt-1&sessionId=s-1",
      { headers: { cookie: "c=1" } },
    );

    const response = await getMessages(request);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: AI_ERROR.SESSION_MISSING,
    });
  });
});

describe("POST /api/chat 触发流式端点", () => {
  const triggerRequest = () =>
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { cookie: "c=1", "content-type": "application/json" },
      body: JSON.stringify({
        agentId: "agt-1",
        sessionId: "s-1",
        messages: [
          { id: "m-1", role: "user", parts: [{ type: "text", text: "你好" }] },
        ],
      }),
    });

  it("触发+订阅接线,成功臂经流转换返回 UI message 流", async () => {
    const agentBody = new ReadableStream<Uint8Array>();
    vi.mocked(getSessionEventCursor).mockResolvedValue("evt-9");
    vi.mocked(triggerChat).mockResolvedValue({
      status: "queued",
      sessionId: "s-1",
      queueItemId: "q-1",
    });
    vi.mocked(subscribeSessionStream).mockResolvedValue(agentBody);
    const uiStream = new ReadableStream({
      start(controller) {
        controller.close();
      },
    });
    vi.mocked(createChatUiMessageStream).mockReturnValue(uiStream);
    const request = triggerRequest();

    const response = await postChat(request);

    expect(getSessionEventCursor).toHaveBeenCalledWith("agt-1", "s-1", "c=1");
    expect(triggerChat).toHaveBeenCalledWith(
      {
        agentId: "agt-1",
        sessionId: "s-1",
        text: "你好",
        attachments: [],
        senderName: "user",
      },
      "c=1",
    );
    expect(subscribeSessionStream).toHaveBeenCalledWith("agt-1", "s-1", "c=1", {
      signal: request.signal,
      after: "evt-9",
    });
    const [streamArg, optionsArg] = vi.mocked(createChatUiMessageStream).mock
      .calls[0]!;
    expect(streamArg).toBe(agentBody);
    expect(optionsArg?.onModelCallUsage).toBeTypeOf("function");
    expect(await response.text()).toBe("");
  });

  it("python 会话缺失契约码透传失败臂,状态 404", async () => {
    vi.mocked(triggerChat).mockRejectedValue(
      new ApiError(AI_ERROR.SESSION_MISSING),
    );

    const response = await postChat(triggerRequest());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: AI_ERROR.SESSION_MISSING,
    });
  });

  it("文本越界 → 输入无效(INVALID_INPUT)带字段级错误", async () => {
    const request = new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { cookie: "c=1", "content-type": "application/json" },
      body: JSON.stringify({
        agentId: "agt-1",
        sessionId: "s-1",
        messages: [{ id: "m-1", role: "user", parts: [] }],
      }),
    });

    const response = await postChat(request);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { text: "chat.error.textRequired" },
    });
  });

  it("无会话 → 未授权(UNAUTHORIZED)", async () => {
    vi.mocked(getCurrentSession).mockResolvedValue(null);

    const response = await postChat(triggerRequest());

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
  });
});

describe("POST /api/chat 稍后作答(S10/S11)", () => {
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
  const deferredInvocation = {
    toolCallId: "call-1",
    replyId: "reply-1",
    questions,
    status: "deferred" as const,
    answers: null,
  };
  const deferredRequest = (overrides: Record<string, unknown> = {}) =>
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { cookie: "c=1", "content-type": "application/json" },
      body: JSON.stringify({
        agentId: "agt-1",
        sessionId: "s-1",
        messages: [
          {
            id: "m-1",
            role: "user",
            parts: [{ type: "text", text: "补充回答之前的问题:\n日历" }],
          },
        ],
        deferredAskUserAnswer: {
          replyId: "reply-1",
          toolCallId: "call-1",
          answers,
        },
        ...overrides,
      }),
    });

  function primeSuccess(): void {
    vi.mocked(getSessionEventCursor).mockResolvedValue("evt-9");
    vi.mocked(triggerChat).mockResolvedValue({
      status: "queued",
      sessionId: "s-1",
      queueItemId: "q-1",
    });
    vi.mocked(subscribeSessionStream).mockResolvedValue(
      new ReadableStream<Uint8Array>(),
    );
    vi.mocked(createChatUiMessageStream).mockReturnValue(
      new ReadableStream({
        start(controller) {
          controller.close();
        },
      }),
    );
  }

  it("S10 处于 deferred 且答案有效 → triggerChat 携带规范化答案 metadata 载荷", async () => {
    primeSuccess();
    vi.mocked(readSessionAskUserState).mockResolvedValue([deferredInvocation]);

    const response = await postChat(deferredRequest());

    expect(response.status).toBe(200);
    expect(triggerChat).toHaveBeenCalledWith(
      expect.objectContaining({
        agentId: "agt-1",
        sessionId: "s-1",
        deferredAskUserAnswer: {
          replyId: "reply-1",
          toolCallId: "call-1",
          answers,
        },
      }),
      "c=1",
    );
  });

  it("S11 提问不存在 → 404 ASK_USER_NOT_FOUND 且不触发发送", async () => {
    vi.mocked(readSessionAskUserState).mockResolvedValue([]);

    const response = await postChat(deferredRequest());

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: AI_ERROR.ASK_USER_NOT_FOUND,
    });
    expect(triggerChat).not.toHaveBeenCalled();
  });

  it("S11 提问非 deferred 状态 → 409 ASK_USER_NOT_PENDING", async () => {
    vi.mocked(readSessionAskUserState).mockResolvedValue([
      { ...deferredInvocation, status: "pending" as const },
    ]);

    const response = await postChat(deferredRequest());

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      ok: false,
      error: AI_ERROR.ASK_USER_NOT_PENDING,
    });
    expect(triggerChat).not.toHaveBeenCalled();
  });

  it("S11 答案未通过逐题校验 → 400 ASK_USER_INVALID", async () => {
    vi.mocked(readSessionAskUserState).mockResolvedValue([deferredInvocation]);

    const response = await postChat(
      deferredRequest({
        deferredAskUserAnswer: {
          replyId: "reply-1",
          toolCallId: "call-1",
          answers: [
            { question: questions[0]!.question, selected: [], other: null },
          ],
        },
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: AI_ERROR.ASK_USER_INVALID,
    });
    expect(triggerChat).not.toHaveBeenCalled();
  });
});
