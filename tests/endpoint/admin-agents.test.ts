/**
 * /api/admin/agents 门控与入参复验接口测试:直接调用 route handler
 * (Request → Response)。python 下游不在真依赖范围(agent 记录落
 * studybuddy_agent 独立库),整文件桩接 @/share/ai/agent-client——本文件只证
 * 权限面与入参复验不触达下游;python 链路映射与异常归一归单元轨实现期。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 * 创建(POST)与删除(DELETE)通道已随 AXY-29 收敛移除,本文件仅覆盖
 * GET 清单读与 PATCH 更新写。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, adminClientMocks, bindingMocks } = vi.hoisted(
  () => ({
    getCurrentSessionMock: vi.fn(),
    adminClientMocks: {
      adminListAgents: vi.fn(),
      adminUpdateAgent: vi.fn(),
    },
    bindingMocks: {
      upsertAgentModelBinding: vi.fn(),
    },
  }),
);

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => adminClientMocks);

vi.mock(
  "@/feature/model-config/application/usecases/service",
  () => bindingMocks,
);

import { AI_ERROR } from "@/share/ai/error";
import { ApiError } from "@/config/error";
import { PATCH } from "@/app/api/admin/agents/[id]/route";
import { GET } from "@/app/api/admin/agents/route";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { ADMIN_AGENT_SYSTEM_PROMPT_MAX } from "@/feature/admin/validation";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import type { AgentChatConfigView } from "@/feature/admin/validation";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  adminClientMocks.adminListAgents.mockReset();
  adminClientMocks.adminUpdateAgent.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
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

/** 框架配置合法夹具(界限内全量)。 */
const VALID_CHAT_CONFIG: AgentChatConfigView = {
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

describe("admin agents 权限门", () => {
  it("无会话时各方法归一未授权(UNAUTHORIZED)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const bodies = await errorBodies([
      GET(getRequest()),
      PATCH(patchRequest("agent-1", { name: "n" }), patchContext("agent-1")),
    ]);
    expect(bodies).toEqual([
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
    ]);
  });

  it("普通角色会话各方法归一禁止访问(FORBIDDEN)且不触达下游", async () => {
    signInAs("user");
    const bodies = await errorBodies([
      GET(getRequest()),
      PATCH(patchRequest("agent-1", { name: "n" }), patchContext("agent-1")),
    ]);
    expect(bodies).toEqual([
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
    ]);
    expect(adminClientMocks.adminListAgents).not.toHaveBeenCalled();
    expect(adminClientMocks.adminUpdateAgent).not.toHaveBeenCalled();
  });
});

describe("admin agents 入参复验", () => {
  it("管理员更新 systemPrompt 超上限归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await PATCH(
      patchRequest("agent-1", {
        systemPrompt: "p".repeat(ADMIN_AGENT_SYSTEM_PROMPT_MAX + 1),
        modelConfigId: "cfg-1",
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

describe("admin agents chatConfig 透传与下游异常", () => {
  it("更新合法配置经动态段透传下游", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminUpdateAgent.mockResolvedValue({
      id: "agt-1",
      name: "n",
      systemPrompt: "p",
      createdAt: "2026-12-01T08:00:00",
      editable: true,
      chatConfig: VALID_CHAT_CONFIG,
    });

    const response = await PATCH(
      patchRequest("agt-1", {
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
      }),
      patchContext("agt-1"),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(adminClientMocks.adminUpdateAgent).toHaveBeenCalledWith(
      "agt-1",
      { chatConfig: VALID_CHAT_CONFIG, modelConfigId: "cfg-1" },
      expect.anything(),
    );
    expect(bindingMocks.upsertAgentModelBinding).toHaveBeenCalledWith(
      "agt-1",
      "cfg-1",
    );
  });

  it("更新不存在 agent 折算 AI 域缺失码(AGENT_MISSING)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminUpdateAgent.mockRejectedValue(
      new ApiError(AI_ERROR.AGENT_MISSING),
    );

    const response = await PATCH(
      patchRequest("agt-x", { name: "n", modelConfigId: "cfg-1" }),
      patchContext("agt-x"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.AGENT_MISSING });
  });

  it("只读项更新(下游禁止)归一保存失败", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminUpdateAgent.mockRejectedValue(
      new Error("agent-service 响应状态 403"),
    );

    const response = await PATCH(
      patchRequest("agt-1", { name: "n", modelConfigId: "cfg-1" }),
      patchContext("agt-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
  });
});
