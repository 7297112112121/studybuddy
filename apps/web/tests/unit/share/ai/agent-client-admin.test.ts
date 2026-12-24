/**
 * python 内网访问端 admin 增删转发测试(AXY-31):fetch 全桩,断言创建
 * POST /agent/ 与删除 DELETE /agent/{id} 的端点 URL、方法与载荷折算;
 * 预期运行结果全红(转发函数未实现)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import {
  adminCreateAgent,
  adminCreateSchedule,
  adminDeleteAgent,
  adminDeleteSchedule,
  adminListSchedules,
  adminUpdateSchedule,
  chatCreateSession,
} from "@/share/ai/agent-client";
import { DISPATCH_ERROR } from "@/feature/dispatch/error";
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

describe("adminCreateAgent 创建 agent 转发", () => {
  it("POST /agent/ 折算 camelCase 入参为框架载荷并回资源 id", async () => {
    const fetchMock = stubFetch(jsonResponse({ agent_id: "agt-new" }, 201));

    const created = await adminCreateAgent(
      { name: "新伙伴", systemPrompt: "提示词" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://127.0.0.1:8000/agent/");
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { cookie: "cookie-a=1" },
      body: JSON.stringify({ name: "新伙伴", system_prompt: "提示词" }),
    });
    expect(created).toEqual({ id: "agt-new" });
  });

  it("创建 404 折算为 AI 域缺失码(AGENT_MISSING)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await adminCreateAgent({ name: "x" }, "cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AI_ERROR.AGENT_MISSING);
  });
});

describe("adminDeleteAgent 删除 agent 转发", () => {
  it("DELETE /agent/{id} 无请求体,204 空回执不进 JSON 解析", async () => {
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

  it("删除 404(重复删除/不存在)折算为 AI 域缺失码(AGENT_MISSING)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await adminDeleteAgent("agt-x", "cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AI_ERROR.AGENT_MISSING);
  });
});

// ── 框架定时调度转发(AXY-32,公开 /schedule/ REST) ──

const SCHEDULE_INPUT = {
  name: "dispatch-r-1",
  description: "内容",
  cronExpression: "0 8 * * *",
  timezone: "Asia/Shanghai",
  agentId: "agt-1",
  chatModelConfig: {
    type: "openai_compatible",
    credentialId: "cred-1",
    model: "gpt-x",
    modelClass: "",
    parameters: { temperature: 0.7 },
  },
  enabled: true,
  stateful: false,
};

describe("adminCreateSchedule 注册转发", () => {
  it("POST /schedule/ 折算 camelCase 入参为框架载荷并回资源 id", async () => {
    const fetchMock = stubFetch(jsonResponse({ schedule_id: "sch-1" }, 201));

    const created = await adminCreateSchedule(SCHEDULE_INPUT, "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/schedule/",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { cookie: "cookie-a=1" },
      body: JSON.stringify({
        name: "dispatch-r-1",
        description: "内容",
        cron_expression: "0 8 * * *",
        timezone: "Asia/Shanghai",
        agent_id: "agt-1",
        chat_model_config: {
          type: "openai_compatible",
          credential_id: "cred-1",
          model: "gpt-x",
          model_class: "",
          parameters: { temperature: 0.7 },
        },
        enabled: true,
        stateful: false,
        permission_mode: "dont_ask",
      }),
    });
    expect(created).toEqual({ scheduleId: "sch-1" });
  });

  it("调度资源缺失(404)折算为投送域码(SCHEDULE_UNAVAILABLE)", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await adminCreateSchedule(SCHEDULE_INPUT, "cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(DISPATCH_ERROR.SCHEDULE_UNAVAILABLE);
  });
});

describe("adminUpdateSchedule 更新转发", () => {
  it("PATCH /schedule/{id} 仅提交字段折 snake_case 进载荷", async () => {
    const fetchMock = stubFetch(jsonResponse({ schedule_id: "sch-1" }));

    await adminUpdateSchedule(
      "sch-1",
      { cronExpression: "5 9 * * *", enabled: false, description: "改写" },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/schedule/sch-1",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      headers: { cookie: "cookie-a=1" },
      body: JSON.stringify({
        cron_expression: "5 9 * * *",
        enabled: false,
        description: "改写",
      }),
    });
  });

  it("空更新载荷为空对象(部分更新语义,无字段不携带)", async () => {
    const fetchMock = stubFetch(jsonResponse({ schedule_id: "sch-1" }));

    await adminUpdateSchedule("sch-1", {}, "cookie-a=1");

    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({});
  });
});

describe("adminDeleteSchedule 注销转发", () => {
  it("DELETE /schedule/{id} 资源 id 经 URI 编码", async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await adminDeleteSchedule("a/b", "cookie-a=1");

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/schedule/a%2Fb",
    );
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "DELETE",
      headers: { cookie: "cookie-a=1" },
    });
  });
});

describe("adminListSchedules 清单转发", () => {
  it("清单记录折算视图:enabled/name 自 data 载荷浮出", async () => {
    stubFetch(
      jsonResponse({
        schedules: [
          {
            id: "sch-1",
            agent_id: "agt-1",
            data: { enabled: true, name: "dispatch-r-1" },
          },
        ],
      }),
    );

    const listed = await adminListSchedules("cookie-a=1");

    expect(listed).toEqual({
      schedules: [
        { id: "sch-1", agent_id: "agt-1", enabled: true, name: "dispatch-r-1" },
      ],
    });
  });

  it("记录缺 data 载荷:复验拒绝(契约裁剪形不放宽)", async () => {
    stubFetch(
      jsonResponse({ schedules: [{ id: "sch-1", agent_id: "agt-1" }] }),
    );

    const error = await adminListSchedules("cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(Error);
  });

  it("清单资源缺失(404)折算为投送域码", async () => {
    stubFetch(new Response("not found", { status: 404 }));

    const error = await adminListSchedules("cookie-a=1").catch(
      (error: unknown) => error,
    );
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(DISPATCH_ERROR.SCHEDULE_UNAVAILABLE);
  });
});

describe("chatCreateSession 会话创建转发", () => {
  it("POST /sessions/ 以 agent 绑定模型配置装配载荷并回会话 id", async () => {
    const fetchMock = stubFetch(jsonResponse({ session_id: "s-1" }, 201));

    const created = await chatCreateSession(
      "agt-1",
      {
        providerType: "openai_compatible",
        credentialId: "cred-1",
        model: "gpt-x",
      },
      "cookie-a=1",
    );

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://127.0.0.1:8000/sessions/",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      agent_id: "agt-1",
      chat_model_config: {
        type: "openai_compatible",
        credential_id: "cred-1",
        model: "gpt-x",
        model_class: "",
        parameters: {},
      },
    });
    expect(created).toEqual({ id: "s-1" });
  });
});
