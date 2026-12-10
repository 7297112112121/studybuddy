/**
 * python 内网访问端测试(src/share/ai/agent-client.ts):fetch 全桩,断言端点
 * URL、方法与载荷组装,响应按消费面裁剪与 AI 域码折算;真实链路归接口轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import {
  adminCreateAgent,
  adminCreateCredential,
  adminDeleteAgent,
  adminDeleteCredential,
  adminListAgents,
  adminListCredentialTypes,
  adminListCredentials,
  adminUpdateAgent,
  adminUpdateCredential,
  chatCreateSession,
  getSessionEventCursor,
  listAgents,
  listSessionMessages,
  listSessions,
  subscribeSessionStream,
  triggerChat,
  userCreateAgent,
  userDeleteAgent,
  userUpdateAgent,
} from "@/share/ai/agent-client";
import { ApiError } from "@/config/error";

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
    expect(
      JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string),
    ).toEqual({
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
        {
          agentId: "agt-1",
          sessionId: "s-x",
          text: "你好",
          senderName: "小张",
        },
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
        {
          agentId: "agt-1",
          sessionId: "s-1",
          text: "你好",
          senderName: "小张",
        },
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
describe("chatCreateSession 创建会话", () => {
  it("以绑定模型配置装配 chat_model_config,POST /sessions/ 回执 session_id 折算为 id", async () => {
    const fetchMock = stubFetch(jsonResponse({ session_id: "s-new-1" }, 201));

    const created = await chatCreateSession(
      "agt-1",
      {
        providerType: "deepseek_credential",
        credentialId: "cred-a",
        model: "deepseek-chat-pro",
      },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { cookie: "cookie-a=1" },
    });
    expect(
      JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string),
    ).toEqual({
      agent_id: "agt-1",
      chat_model_config: {
        type: "deepseek_credential",
        credential_id: "cred-a",
        model: "deepseek-chat-pro",
        model_class: "",
        parameters: {},
      },
    });
    expect(created).toEqual({ id: "s-new-1" });
  });
});

describe("admin 域 agent 方法", () => {
  /** python 载荷的框架配置消费面夹具(snake_case wire 现状)。 */
  const CHAT_CONFIG_WIRE = {
    context_config: {
      trigger_ratio: 0.8,
      reserve_ratio: 0.1,
      context_buffer_ratio: 0.2,
      compression_prompt: "压缩模板",
      summary_template: "摘要模板",
      summary_schema: { type: "object" },
      tool_result_limit: 50000,
      compression_fallback_to_truncation: true,
      compression_tool_enabled: false,
      max_image_num: 5,
    },
    react_config: {
      max_iters: 50,
      structured_output_grace_iters: 5,
      stop_on_reject: false,
      interruption_message: "中断回复",
      interruption_raise_cancelled_error: false,
    },
    invite_config: { invitable: false, invite_description: null },
  };

  /** 映射后的 camelCase 视图期望值。 */
  const CHAT_CONFIG_VIEW = {
    contextConfig: {
      triggerRatio: 0.8,
      reserveRatio: 0.1,
      contextBufferRatio: 0.2,
      compressionPrompt: "压缩模板",
      summaryTemplate: "摘要模板",
      summarySchema: { type: "object" },
      toolResultLimit: 50000,
      compressionFallbackToTruncation: true,
      compressionToolEnabled: false,
      maxImageNum: 5,
    },
    reactConfig: {
      maxIters: 50,
      structuredOutputGraceIters: 5,
      stopOnReject: false,
      interruptionMessage: "中断回复",
      interruptionRaiseCancelledError: false,
    },
    inviteConfig: { invitable: false, inviteDescription: null },
  };

  it("adminListAgents GET /agent/ 载荷裁剪为管理视图(含框架配置)", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        agents: [
          {
            id: "agt-1",
            created_at: "2026-12-01T08:00:00.000000",
            editable: true,
            data: {
              name: "student-buddy",
              system_prompt: "角色:学习伙伴",
              chat_config: CHAT_CONFIG_WIRE,
            },
            user_id: "admin-1",
          },
        ],
        total: 1,
      }),
    );

    const agents = await adminListAgents("cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/agent/");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { cookie: "cookie-a=1" },
    });
    expect(agents).toEqual([
      {
        id: "agt-1",
        name: "student-buddy",
        systemPrompt: "角色:学习伙伴",
        createdAt: "2026-12-01T08:00:00.000000",
        editable: true,
        chatConfig: CHAT_CONFIG_VIEW,
      },
    ]);
  });

  it("adminCreateAgent POST /agent/ 载荷折算全量字段并回资源 id", async () => {
    const fetchMock = stubFetch(jsonResponse({ agent_id: "agt-new-1" }, 201));

    const created = await adminCreateAgent(
      {
        name: "new-buddy",
        systemPrompt: "新提示词",
        chatConfig: CHAT_CONFIG_VIEW,
      },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/agent/");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({
        name: "new-buddy",
        system_prompt: "新提示词",
        chat_config: CHAT_CONFIG_WIRE,
      }),
    });
    expect(created).toEqual({ id: "agt-new-1" });
  });

  it("adminUpdateAgent 仅提交字段参与折算(PATCH 部分更新)", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        id: "agt-1",
        created_at: "2026-12-01T08:00:00.000000",
        editable: true,
        data: {
          name: "student-buddy",
          system_prompt: "更新后提示词",
          chat_config: CHAT_CONFIG_WIRE,
        },
      }),
    );

    const updated = await adminUpdateAgent(
      "agt-1",
      { systemPrompt: "更新后提示词" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/agent/agt-1",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ system_prompt: "更新后提示词" }),
    });
    expect(updated).toEqual({
      id: "agt-1",
      name: "student-buddy",
      systemPrompt: "更新后提示词",
      createdAt: "2026-12-01T08:00:00.000000",
      editable: true,
      chatConfig: CHAT_CONFIG_VIEW,
    });
  });

  it("adminUpdateAgent 提交框架配置按 snake_case 折算", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        id: "agt-1",
        created_at: "2026-12-01T08:00:00.000000",
        editable: true,
        data: {
          name: "n",
          system_prompt: "p",
          chat_config: CHAT_CONFIG_WIRE,
        },
      }),
    );

    await adminUpdateAgent(
      "agt-1",
      { chatConfig: CHAT_CONFIG_VIEW },
      "cookie-a=1",
    );

    expect(
      JSON.parse((fetchMock.mock.calls[0]?.[1] as RequestInit).body as string),
    ).toEqual({ chat_config: CHAT_CONFIG_WIRE });
  });

  it("adminUpdateAgent 全缺省输入折算为空对象 PATCH", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        id: "agt-1",
        created_at: "2026-12-01T08:00:00.000000",
        editable: true,
        data: {
          name: "n",
          system_prompt: "p",
          chat_config: CHAT_CONFIG_WIRE,
        },
      }),
    );

    await adminUpdateAgent("agt-1", {}, "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ body: "{}" });
  });

  it("adminUpdateAgent 404 折算为 AI 域缺失码(AGENT_MISSING)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await adminUpdateAgent(
      "agt-1",
      { name: "n" },
      "cookie-a=1",
    ).catch((error: unknown) => error);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AI_ERROR.AGENT_MISSING);
  });

  it("adminDeleteAgent DELETE /agent/{id} 无请求体,204 空回执不进 JSON 解析", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await adminDeleteAgent("agt-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/agent/agt-1",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "DELETE",
      headers: { cookie: "cookie-a=1" },
    });
  });

  it("adminDeleteAgent 404 折算为 AI 域缺失码(AGENT_MISSING)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await adminDeleteAgent("agt-1", "cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AI_ERROR.AGENT_MISSING);
  });
});

describe("用户角色域 agent 端点(python 客户端半边)", () => {
  it("userCreateAgent POST /agent/ 载荷折算名称与系统提示词并回资源 id", async () => {
    const fetchMock = stubFetch(jsonResponse({ agent_id: "agt-user-1" }, 201));

    const created = await userCreateAgent(
      { name: "角色甲", systemPrompt: "角色提示词" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/agent/");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { cookie: "cookie-a=1" },
      body: JSON.stringify({ name: "角色甲", system_prompt: "角色提示词" }),
    });
    expect(created).toEqual({ id: "agt-user-1" });
  });

  it("userUpdateAgent 仅提交字段参与折算(PATCH 部分更新)", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        id: "agt-user-1",
        created_at: "2026-12-01T08:00:00.000000",
        editable: true,
        data: { name: "新名", system_prompt: "新提示词" },
      }),
    );

    await userUpdateAgent(
      "agt-user-1",
      { name: "新名", systemPrompt: "新提示词" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/agent/agt-user-1",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ name: "新名", system_prompt: "新提示词" }),
    });
  });

  it("userUpdateAgent 404 折算为 AI 域缺失码(AGENT_MISSING)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await userUpdateAgent(
      "agt-user-1",
      { name: "新名" },
      "cookie-a=1",
    ).catch((error: unknown) => error);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AI_ERROR.AGENT_MISSING);
  });

  it("userDeleteAgent DELETE /agent/{id} 无请求体,204 空回执不进 JSON 解析", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await userDeleteAgent("agt-user-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/agent/agt-user-1",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "DELETE",
      headers: { cookie: "cookie-a=1" },
    });
  });

  it("userDeleteAgent 404 折算为 AI 域缺失码(AGENT_MISSING)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await userDeleteAgent("agt-user-1", "cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AI_ERROR.AGENT_MISSING);
  });
});

describe("admin 凭据端点(python 客户端半边)", () => {
  it("adminListCredentialTypes:GET /credential/schemas 映射类型与展示名", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        schemas: [
          {
            title: "DeepSeek API",
            properties: { type: { const: "deepseek_credential" } },
          },
          {
            title: "OpenAI API",
            properties: { type: { const: "openai_credential" } },
          },
        ],
      }),
    );

    const types = await adminListCredentialTypes("cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/credential/schemas",
    );
    expect(types).toEqual([
      { type: "deepseek_credential", title: "DeepSeek API" },
      { type: "openai_credential", title: "OpenAI API" },
    ]);
  });

  it("adminCreateCredential:POST /credential/,data 按官方 schema 组装", async () => {
    const fetchMock = stubFetch(
      jsonResponse({ credential_id: "cred-new" }, 201),
    );

    const created = await adminCreateCredential(
      {
        type: "deepseek_credential",
        name: "deepseek-主力",
        apiKey: "sk-test",
        baseUrl: "https://api.example.com",
      },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/credential/",
    );
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ cookie: "cookie-a=1" });
    expect(JSON.parse(init.body as string)).toEqual({
      data: {
        type: "deepseek_credential",
        name: "deepseek-主力",
        api_key: "sk-test",
        base_url: "https://api.example.com",
      },
    });
    expect(created).toEqual({ id: "cred-new" });
  });

  it("adminUpdateCredential:PATCH /credential/{id} 全量 payload", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        id: "cred-1",
        user_id: "admin-1",
        data: { type: "deepseek_credential", name: "n" },
        editable: true,
      }),
    );

    await adminUpdateCredential(
      "cred-1",
      { type: "deepseek_credential", name: "n", apiKey: "sk-new" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/credential/cred-1",
    );
    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      data: { type: "deepseek_credential", name: "n", api_key: "sk-new" },
    });
  });

  it("adminDeleteCredential:DELETE /credential/{id} 204 空回执", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await adminDeleteCredential("cred-1", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/credential/cred-1",
    );
    expect((fetchMock.mock.calls[0]?.[1] as RequestInit).method).toBe("DELETE");
  });

  it("adminListCredentials:GET /credential/ 裁剪为 id+data(自有记录不掩码)", async () => {
    const fetchMock = stubFetch(
      jsonResponse({
        credentials: [
          {
            id: "cred-1",
            user_id: "admin-1",
            data: { type: "deepseek_credential", api_key: "sk-old" },
            editable: true,
          },
        ],
        total: 1,
      }),
    );

    const credentials = await adminListCredentials("cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/credential/",
    );
    expect(credentials).toEqual([
      {
        id: "cred-1",
        data: { type: "deepseek_credential", api_key: "sk-old" },
      },
    ]);
  });
});
