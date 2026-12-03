/**
 * /api/admin/agents 门控与入参复验接口测试:直接调用 route handler
 * (Request → Response)。python 下游不在真依赖范围(agent 记录落
 * studybuddy_agent 独立库),整文件桩接 @/ai/agent-client——本文件只证
 * 权限面与入参复验不触达下游;python 链路映射与异常归一归单元轨实现期。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 * 预期运行结果全红(管理员契约变体为骨架占位),等待实现落地。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, adminClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  adminClientMocks: {
    adminListAgents: vi.fn(),
    adminCreateAgent: vi.fn(),
    adminUpdateAgent: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/ai/agent-client", () => adminClientMocks);

import { PATCH } from "@/app/api/admin/agents/[id]/route";
import { GET, POST } from "@/app/api/admin/agents/route";
import { API_ROUTES, apiAdminAgent } from "@/app/api/routes";
import type { AuthSession } from "@/auth/queries";
import { API_ERROR } from "@/common/error";
import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
  ADMIN_ROLE,
} from "@/validation/admin";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  adminClientMocks.adminListAgents.mockReset();
  adminClientMocks.adminCreateAgent.mockReset();
  adminClientMocks.adminUpdateAgent.mockReset();
});

/** 会话桩:按角色返回登录态(角色即权限判定的桩面)。 */
function signInAs(role: string): void {
  const session: AuthSession = {
    user: { id: "admin-1", name: "管理员", username: "admin", role },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function getRequest(): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminAgents}`);
}

function postRequest(body: unknown): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminAgents}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function patchRequest(agentId: string, body: unknown): Request {
  return new Request(`${ORIGIN}${apiAdminAgent(agentId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function patchContext(agentId: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: agentId }) };
}

async function errorBodies(requests: Promise<Response>[]): Promise<string[]> {
  const responses = await Promise.all(requests);
  return Promise.all(
    responses.map(async (response) => (await response.json()).error),
  );
}

describe("admin agents 权限门", () => {
  it("无会话时各方法归一未授权(UNAUTHORIZED)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const bodies = await errorBodies([
      GET(getRequest()),
      POST(postRequest({ name: "n", systemPrompt: "p" })),
      PATCH(patchRequest("agent-1", { name: "n" }), patchContext("agent-1")),
    ]);
    expect(bodies).toEqual([
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
    ]);
  });

  it("普通角色会话各方法归一禁止访问(FORBIDDEN)且不触达下游", async () => {
    signInAs("user");
    const bodies = await errorBodies([
      GET(getRequest()),
      POST(postRequest({ name: "n", systemPrompt: "p" })),
      PATCH(patchRequest("agent-1", { name: "n" }), patchContext("agent-1")),
    ]);
    expect(bodies).toEqual([
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
    ]);
    expect(adminClientMocks.adminListAgents).not.toHaveBeenCalled();
    expect(adminClientMocks.adminCreateAgent).not.toHaveBeenCalled();
    expect(adminClientMocks.adminUpdateAgent).not.toHaveBeenCalled();
  });
});

describe("admin agents 入参复验", () => {
  it("管理员创建 name 为空归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(postRequest({ name: "", systemPrompt: "p" }));
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { name: "admin.error.nameRequired" },
    });
  });

  it("管理员创建 name 超上限归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "甲".repeat(ADMIN_AGENT_NAME_MAX + 1),
        systemPrompt: "p",
      }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { name: "admin.error.nameTooLong" },
    });
  });

  it("管理员创建 systemPrompt 为空归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(postRequest({ name: "n", systemPrompt: "" }));
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { systemPrompt: "admin.error.promptRequired" },
    });
  });

  it("管理员创建 systemPrompt 超上限归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX + 1),
      }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { systemPrompt: "admin.error.promptTooLong" },
    });
  });

  it("管理员更新 systemPrompt 超上限归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await PATCH(
      patchRequest("agent-1", {
        systemPrompt: "p".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX + 1),
      }),
      patchContext("agent-1"),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { systemPrompt: "admin.error.promptTooLong" },
    });
  });
});
