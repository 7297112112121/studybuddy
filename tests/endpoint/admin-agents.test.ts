/**
 * /api/admin/agents 门控与入参复验接口测试:直接调用 route handler
 * (Request → Response)。python 下游不在真依赖范围(agent 记录落
 * studybuddy_agent 独立库),整文件桩接 @/share/ai/agent-client——本文件只证
 * 权限面与入参复验不触达下游;python 链路映射与异常归一归单元轨实现期。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 * 预期运行结果全红(管理员契约变体为骨架占位),等待实现落地。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, adminClientMocks, bindingMocks, publishMocks } =
  vi.hoisted(() => ({
    getCurrentSessionMock: vi.fn(),
    adminClientMocks: {
      adminListAgents: vi.fn(),
      adminCreateAgent: vi.fn(),
      adminUpdateAgent: vi.fn(),
    },
    bindingMocks: {
      upsertAgentModelBinding: vi.fn(),
      deleteAgentModelBinding: vi.fn(),
    },
    publishMocks: {
      initAgentPublishState: vi.fn(),
    },
  }));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => adminClientMocks);

vi.mock(
  "@/feature/model-config/application/usecases/service",
  () => bindingMocks,
);

vi.mock(
  "@/feature/agent-publish/application/usecases/service",
  () => publishMocks,
);

import { AI_ERROR } from "@/share/ai/error";
import { ApiError } from "@/config/error";
import { PATCH } from "@/app/api/admin/agents/[id]/route";
import { GET, POST } from "@/app/api/admin/agents/route";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import {
  ADMIN_AGENT_NAME_MAX,
  ADMIN_AGENT_SYSTEM_PROMPT_MAX,
  CONTEXT_TRIGGER_RATIO_MAX,
  REACT_MAX_ITERS_MIN,
} from "@/feature/admin/validation";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import type { AgentChatConfigView } from "@/feature/admin/validation";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  adminClientMocks.adminListAgents.mockReset();
  adminClientMocks.adminCreateAgent.mockReset();
  adminClientMocks.adminUpdateAgent.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
  bindingMocks.deleteAgentModelBinding.mockReset();
  publishMocks.initAgentPublishState.mockReset();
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
    const response = await POST(
      postRequest({
        name: "",
        systemPrompt: "p",
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
      }),
    );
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
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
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
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "",
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
      }),
    );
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
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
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

  it("管理员创建缺模型绑定归一输入无效(业务裁决:agent 必绑模型)", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: VALID_CHAT_CONFIG,
      }),
    );
    const body = await response.json();
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    // 字段缺失走 zod invalid_type 默认消息(存量惯例,前端按键渲染文案)
    expect(body.fieldErrors).toHaveProperty("modelConfigId");
  });
});

/** 框架配置合法夹具(界限内全量,场景表 S1 基本流入参)。 */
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

describe("admin agents chatConfig 校验镜像", () => {
  it("创建触发比例越上界归一输入无效,下游不触达", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: {
          ...VALID_CHAT_CONFIG,
          contextConfig: {
            ...VALID_CHAT_CONFIG.contextConfig,
            triggerRatio: CONTEXT_TRIGGER_RATIO_MAX + 0.1,
          },
        },
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { chatConfig: "admin.config.error.triggerRatio" },
    });
    expect(adminClientMocks.adminCreateAgent).not.toHaveBeenCalled();
  });

  it("创建保留比例未小于触发比例(交叉约束)归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: {
          ...VALID_CHAT_CONFIG,
          contextConfig: {
            ...VALID_CHAT_CONFIG.contextConfig,
            triggerRatio: 0.5,
            reserveRatio: 0.6,
          },
        },
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { chatConfig: "admin.config.error.reserveRatio" },
    });
  });

  it("创建开启借用缺展示文案(交叉约束)归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: {
          ...VALID_CHAT_CONFIG,
          inviteConfig: { invitable: true, inviteDescription: null },
        },
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { chatConfig: "admin.config.error.inviteDescription" },
    });
  });

  it("创建摘要结构非对象归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: {
          ...VALID_CHAT_CONFIG,
          contextConfig: {
            ...VALID_CHAT_CONFIG.contextConfig,
            summarySchema: [] as unknown as Record<string, unknown>,
          },
        },
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
  });

  it("创建最大推理迭代非正归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: {
          ...VALID_CHAT_CONFIG,
          reactConfig: {
            ...VALID_CHAT_CONFIG.reactConfig,
            maxIters: REACT_MAX_ITERS_MIN - 1,
          },
        },
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { chatConfig: "admin.config.error.maxIters" },
    });
  });
});

describe("admin agents chatConfig 透传与下游异常", () => {
  it("创建合法全量配置透传下游(camelCase 入参原样)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-new" });

    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: { id: "agt-new" } });
    expect(adminClientMocks.adminCreateAgent).toHaveBeenCalledWith(
      {
        name: "n",
        systemPrompt: "p",
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
      },
      expect.anything(),
    );
    expect(bindingMocks.upsertAgentModelBinding).toHaveBeenCalledWith(
      "agt-new",
      "cfg-1",
    );
  });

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

  it("下游异常归一保存失败(SAVE_FAILED)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockRejectedValue(
      new Error("agent-service 响应状态 500"),
    );

    const response = await POST(
      postRequest({
        name: "n",
        systemPrompt: "p",
        chatConfig: VALID_CHAT_CONFIG,
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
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
