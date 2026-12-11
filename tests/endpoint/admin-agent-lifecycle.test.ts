/**
 * /api/admin/agents 创建(POST)与删除(DELETE)通道接口测试(AXY-31):
 * 直接调用 route handler(Request → Response)。python 下游不在真依赖
 * 范围,桩接 @/share/ai/agent-client;Next 侧行清理(发布状态/模型绑定)
 * 桩接对应域服务。本文件只证权限面、入参复验与编排链路;
 * 预期运行结果全红(POST/DELETE 通道与绑定清理服务未实现)。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, adminClientMocks, publishMocks, bindingMocks } =
  vi.hoisted(() => ({
    getCurrentSessionMock: vi.fn(),
    adminClientMocks: {
      adminCreateAgent: vi.fn(),
      adminDeleteAgent: vi.fn(),
    },
    publishMocks: {
      initAgentPublishState: vi.fn(),
      deleteAgentPublishState: vi.fn(),
    },
    bindingMocks: {
      upsertAgentModelBinding: vi.fn(),
      deleteAgentModelBinding: vi.fn(),
    },
  }));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => adminClientMocks);

vi.mock("@/feature/agent-publish/application/usecases/service", () => ({
  initAgentPublishState: publishMocks.initAgentPublishState,
  deleteAgentPublishState: publishMocks.deleteAgentPublishState,
}));

vi.mock(
  "@/feature/model-config/application/usecases/service",
  () => bindingMocks,
);

import { AI_ERROR } from "@/share/ai/error";
import { ApiError } from "@/config/error";
import { DELETE } from "@/app/api/admin/agents/[id]/route";
import { POST } from "@/app/api/admin/agents/route";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import { ADMIN_AGENT_NAME_MAX } from "@/feature/admin/validation";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  adminClientMocks.adminCreateAgent.mockReset();
  adminClientMocks.adminDeleteAgent.mockReset();
  publishMocks.initAgentPublishState.mockReset();
  publishMocks.deleteAgentPublishState.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
  bindingMocks.deleteAgentModelBinding.mockReset();
});

/** 会话桩:按角色返回登录态(角色即权限判定的桩面)。 */
function signInAs(role: string): void {
  const session: AuthSession = {
    user: { id: "admin-1", name: "管理员", username: "admin", role },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function postRequest(body: unknown): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminAgents}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function deleteRequest(agentId: string): Request {
  return new Request(`${ORIGIN}${apiAdminAgent(agentId)}`, {
    method: "DELETE",
  });
}

function deleteContext(agentId: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: agentId }) };
}

describe("admin agent 创建通道(POST,S-2)", () => {
  it("管理员仅填名称创建成功:透传框架 + 显式初始化未发布发布状态行(BR-2)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-new" });

    const response = await POST(postRequest({ name: "新伙伴" }));
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: { id: "agt-new" } });
    expect(adminClientMocks.adminCreateAgent).toHaveBeenCalledWith(
      { name: "新伙伴" },
      expect.anything(),
    );
    expect(publishMocks.initAgentPublishState).toHaveBeenCalledWith("agt-new");
    // 未填模型绑定:不落绑定
    expect(bindingMocks.upsertAgentModelBinding).not.toHaveBeenCalled();
  });

  it("创建携带可选字段一步填全:提示词/对话配置/模型绑定透传并落绑定", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-full" });

    const response = await POST(
      postRequest({
        name: "全量伙伴",
        systemPrompt: "你是测试助手",
        modelConfigId: "cfg-1",
      }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(adminClientMocks.adminCreateAgent).toHaveBeenCalledWith(
      { name: "全量伙伴", systemPrompt: "你是测试助手" },
      expect.anything(),
    );
    expect(bindingMocks.upsertAgentModelBinding).toHaveBeenCalledWith(
      "agt-full",
      "cfg-1",
    );
    expect(publishMocks.initAgentPublishState).toHaveBeenCalledWith("agt-full");
  });

  it("名称超上限归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);

    const response = await POST(
      postRequest({ name: "n".repeat(ADMIN_AGENT_NAME_MAX + 1) }),
    );
    const body = await response.json();

    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { name: "admin.error.nameTooLong" },
    });
    expect(adminClientMocks.adminCreateAgent).not.toHaveBeenCalled();
  });

  it("框架创建成功而发布状态初始化失败 → 补偿删框架 agent,不产生半生效", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-half" });
    publishMocks.initAgentPublishState.mockRejectedValue(new Error("db down"));

    const response = await POST(postRequest({ name: "半生效" }));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(adminClientMocks.adminDeleteAgent).toHaveBeenCalledWith(
      "agt-half",
      expect.anything(),
    );
  });
});

describe("admin agent 删除通道(DELETE,S-8)", () => {
  it("管理员删除成功:透传框架级联 + Next 侧行清理(发布状态与模型绑定)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminDeleteAgent.mockResolvedValue(undefined);

    const response = await DELETE(
      deleteRequest("agt-1"),
      deleteContext("agt-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: true });
    expect(adminClientMocks.adminDeleteAgent).toHaveBeenCalledWith(
      "agt-1",
      expect.anything(),
    );
    expect(publishMocks.deleteAgentPublishState).toHaveBeenCalledWith("agt-1");
    expect(bindingMocks.deleteAgentModelBinding).toHaveBeenCalledWith("agt-1");
  });

  it("删除不存在 agent(重复删除)归一缺失码不扩散(S-8)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminDeleteAgent.mockRejectedValue(
      new ApiError(AI_ERROR.AGENT_MISSING),
    );

    const response = await DELETE(
      deleteRequest("agt-x"),
      deleteContext("agt-x"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.AGENT_MISSING });
    expect(publishMocks.deleteAgentPublishState).not.toHaveBeenCalled();
  });

  it("普通角色会话删除归一禁止访问且不触达下游", async () => {
    signInAs("user");

    const response = await DELETE(
      deleteRequest("agt-1"),
      deleteContext("agt-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.FORBIDDEN });
    expect(adminClientMocks.adminDeleteAgent).not.toHaveBeenCalled();
  });

  it("无会话删除归一未授权", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await DELETE(
      deleteRequest("agt-1"),
      deleteContext("agt-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });
});
