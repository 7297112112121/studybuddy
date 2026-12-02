/**
 * python 内网访问端测试(src/ai/agent-client.ts):fetch 全桩,断言端点
 * URL、方法与载荷组装,响应按消费面裁剪与 AI 域码折算;真实链路归接口轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/ai/error";
import {
  getSessionEventCursor,
  listAgents,
  listSessionMessages,
  listSessions,
  subscribeSessionStream,
  triggerChat,
} from "@/ai/agent-client";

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

describe("listAgents 列 agent", () => {
  it("GET /agent/ 透传 Cookie,载荷裁剪为 id+name+createdAt", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        agents: [
          {
            id: "agt-1",
            created_at: "2026-12-01T08:00:00.000000",
            data: { name: "student-buddy", system_prompt: "…" },
            user_id: "u-1",
            editable: true,
          },
        ],
        total: 1,
      }),
    );

    const agents = await listAgents("cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/agent/");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { cookie: "cookie-a=1" },
    });
    expect(agents).toEqual([
      {
        id: "agt-1",
        name: "student-buddy",
        createdAt: "2026-12-01T08:00:00.000000",
      },
    ]);
  });
});

describe("listSessions 列会话", () => {
  it("GET /sessions/ 带 agent_id 查询参数,载荷裁剪为会话摘要", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        sessions: [
          {
            session: {
              id: "s-1",
              config: { name: null, workspace_id: "w-1" },
              updated_at: "2026-12-01T08:00:00Z",
            },
            is_running: false,
            status: "idle",
            team: null,
          },
        ],
        total: 1,
      }),
    );

    const sessions = await listSessions("agt-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/?agent_id=agt-1",
    );
    expect(sessions).toEqual([
      {
        id: "s-1",
        name: null,
        isRunning: false,
        updatedAt: "2026-12-01T08:00:00Z",
      },
    ]);
  });

  it("agent 不可见(404)折算 AI_AGENT_MISSING 契约码", async () => {
    stubFetch(jsonResponse({ detail: "Agent not found." }, 404));

    await expect(listSessions("agt-x", "cookie-a=1")).rejects.toMatchObject({
      code: AI_ERROR.AGENT_MISSING,
    });
  });
});

describe("triggerChat 触发聊天", () => {
  it("POST /chat/ 组装 Msg 文本载荷,响应裁剪为触发三元组", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        status: "queued",
        session_id: "s-1",
        queue_item_id: "q-1",
      }),
    );

    const trigger = await triggerChat(
      { agentId: "agt-1", sessionId: "s-1", text: "你好", senderName: "小张" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/chat/");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { cookie: "cookie-a=1", "content-type": "application/json" },
    });
    expect(JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string)).toEqual({
      agent_id: "agt-1",
      session_id: "s-1",
      input: {
        name: "小张",
        role: "user",
        content: [{ type: "text", text: "你好" }],
      },
    });
    expect(trigger).toEqual({
      status: "queued",
      sessionId: "s-1",
      queueItemId: "q-1",
    });
  });

  it("会话不存在或非本人(404)折算 AI_SESSION_MISSING 契约码", async () => {
    stubFetch(jsonResponse({ detail: "Session 's-1' not found." }, 404));

    await expect(
      triggerChat(
        { agentId: "agt-1", sessionId: "s-x", text: "你好", senderName: "小张" },
        "cookie-a=1",
      ),
    ).rejects.toMatchObject({ code: AI_ERROR.SESSION_MISSING });
  });

  it("python 不可达时原样上抛,不自折兜底码", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );

    await expect(
      triggerChat(
        { agentId: "agt-1", sessionId: "s-1", text: "你好", senderName: "小张" },
        "cookie-a=1",
      ),
    ).rejects.toThrow("ECONNREFUSED");
  });
});

describe("getSessionEventCursor 取重放位点", () => {
  it("GET messages 端点 limit=1,裁剪出 event_cursor", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        messages: [],
        event_cursor: "evt-9",
        is_running: false,
        has_more: false,
      }),
    );

    const cursor = await getSessionEventCursor("agt-1", "s-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/messages?agent_id=agt-1&limit=1",
    );
    expect(cursor).toBe("evt-9");
  });

  it("首轮无 checkpoint(event_cursor null)原样透传 null", async () => {
    stubFetch(
      jsonResponse({
        messages: [],
        event_cursor: null,
        is_running: false,
        has_more: false,
      }),
    );

    const cursor = await getSessionEventCursor("agt-1", "s-1", "cookie-a=1");

    expect(cursor).toBeNull();
  });

  it("会话不存在(404)折算 AI_SESSION_MISSING 契约码", async () => {
    stubFetch(jsonResponse({ detail: "Session 's-x' not found." }, 404));

    await expect(
      getSessionEventCursor("agt-1", "s-x", "cookie-a=1"),
    ).rejects.toMatchObject({ code: AI_ERROR.SESSION_MISSING });
  });
});

describe("listSessionMessages 取会话历史", () => {
  it("GET messages 端点默认 limit=10,Msg 裁剪为 UI message 视图(system 与无文本剔除)", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        messages: [
          {
            id: "m-s",
            role: "system",
            name: "sys",
            content: [{ type: "text", text: "系统提示" }],
          },
          {
            id: "m-1",
            role: "user",
            name: "user",
            content: [{ type: "text", text: "帮我安排复习" }],
          },
          {
            id: "m-2",
            role: "assistant",
            name: "agt",
            content: [
              { type: "thinking", thinking: "…" },
              { type: "text", text: "好的," },
              { type: "text", text: "先看任务清单。" },
            ],
          },
          { id: "m-3", role: "assistant", name: "agt", content: [] },
        ],
        event_cursor: "evt-9",
        is_running: false,
        has_more: true,
      }),
    );

    const messages = await listSessionMessages("agt-1", "s-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/messages?agent_id=agt-1&limit=10",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { cookie: "cookie-a=1" },
    });
    expect(messages).toEqual([
      {
        id: "m-1",
        role: "user",
        parts: [{ type: "text", text: "帮我安排复习" }],
      },
      {
        id: "m-2",
        role: "assistant",
        parts: [
          { type: "text", text: "好的," },
          { type: "text", text: "先看任务清单。" },
        ],
      },
    ]);
  });

  it("limit 选项拼入查询参数", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        messages: [],
        event_cursor: null,
        is_running: false,
        has_more: false,
      }),
    );

    await listSessionMessages("agt-1", "s-1", "cookie-a=1", { limit: 25 });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/messages?agent_id=agt-1&limit=25",
    );
  });

  it("会话不存在(404)折算 AI_SESSION_MISSING 契约码", async () => {
    stubFetch(jsonResponse({ detail: "Session 's-x' not found." }, 404));

    await expect(
      listSessionMessages("agt-1", "s-x", "cookie-a=1"),
    ).rejects.toMatchObject({ code: AI_ERROR.SESSION_MISSING });
  });
});

describe("subscribeSessionStream 订阅会话事件流", () => {
  it("GET 会话流端点透传 Cookie,返回响应体字节流", async () => {
    const fetchMock = stubFetch(new Response('data: {"ok":true}\n\n'));

    const body = await subscribeSessionStream("agt-1", "s-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/stream?agent_id=agt-1",
    );
    expect(body).toBeInstanceOf(ReadableStream);
  });

  it("携带 after 位点时拼入查询参数", async () => {
    const fetchMock = stubFetch(new Response('data: {"ok":true}\n\n'));

    await subscribeSessionStream("agt-1", "s-1", "cookie-a=1", {
      after: "evt-9",
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/s-1/stream?agent_id=agt-1&after=evt-9",
    );
  });

  it("非 200 响应原样上抛", async () => {
    stubFetch(new Response("boom", { status: 500 }));

    await expect(
      subscribeSessionStream("agt-1", "s-1", "cookie-a=1"),
    ).rejects.toThrow();
  });
});
