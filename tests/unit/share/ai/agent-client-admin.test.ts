/**
 * python 内网访问端 admin 增删转发测试(AXY-31):fetch 全桩,断言创建
 * POST /agent/ 与删除 DELETE /agent/{id} 的端点 URL、方法与载荷折算;
 * 预期运行结果全红(转发函数未实现)。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { AI_ERROR } from "@/share/ai/error";
import {
  adminCreateAgent,
  adminDeleteAgent,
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
