/**
 * /api/admin/tools 与 /api/admin/agents/[id]/tools 门控、复验与场景接口
 * 测试:直接调用 route handler(Request → Response)。业务编排不在真依赖
 * 范围(工具行落 Next 主库为真依赖,但 mcp 凭据写链出网框架端点),整文件
 * 桩接工具服务层——本文件证权限面与入参复验不触达业务、域码折算透传,
 * 以及场景断言预留;编排与落库映射归实现期。getCurrentSession 依赖请求
 * 上下文,以 vi.mock 桩接(逐例重置)。契约切面(权限/复验)已随骨架落地,
 * 预期首跑呈混合基线:权限与复验用例绿,场景断言预留用例红,等待业务
 * 实现落地。场景编号对照《场景测试用例表》(backend_architecture_design
 * 流程 4 产出)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, serviceMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  serviceMocks: {
    listTools: vi.fn(),
    createMcpTool: vi.fn(),
    updateTool: vi.fn(),
    setToolState: vi.fn(),
    listAffectedAgents: vi.fn(),
    updateAgentTools: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/services/tool/queries", () => serviceMocks);
vi.mock("@/services/tool/service", () => serviceMocks);

import { AI_ERROR } from "@/ai/error";
import { ApiError, API_ERROR } from "@/common/error";
import { PATCH } from "@/app/api/admin/tools/[id]/route";
import {
  GET as affectedAgentsGET,
} from "@/app/api/admin/tools/[id]/affected-agents/route";
import { POST as statePOST } from "@/app/api/admin/tools/[id]/state/route";
import { PUT as agentToolsPUT } from "@/app/api/admin/agents/[id]/tools/route";
import { GET, POST } from "@/app/api/admin/tools/route";
import { API_ROUTES, apiAdminAgentTools, apiAdminTool, apiAdminToolState } from "@/app/api/routes";
import type { AuthSession } from "@/auth/queries";
import {
  ADMIN_ROLE,
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
  adminToolCreateSchema,
  adminToolStateSchema,
} from "@/validation/admin";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  Object.values(serviceMocks).forEach((mock) => mock.mockReset());
});

/** 会话桩:按角色返回登录态(角色即权限判定的桩面)。 */
function signInAs(role: string): void {
  const session: AuthSession = {
    user: { id: "admin-1", name: "管理员", username: "admin", role },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function getRequest(path: string): Request {
  return new Request(`${ORIGIN}${path}`, { method: "GET" });
}

function jsonRequest(path: string, method: string, body: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

const VALID_CREATE = {
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  isTeamDeveloped: true,
  connectionConfig: { transport: "stdio", command: "docker", args: ["run", "srv"] },
};

describe("权限门控(契约切面,已落地,预期绿)", () => {
  it("A1 未登录读工具清单归一未授权(UNAUTHORIZED)", async () => {
    const response = await GET(getRequest(API_ROUTES.adminTools));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });

  it("A2 非管理员角色归一禁止访问(FORBIDDEN)", async () => {
    signInAs("user");
    const response = await GET(getRequest(API_ROUTES.adminTools));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.FORBIDDEN });
  });

  it("A2b 非管理员写工具集归一禁止访问(FORBIDDEN)", async () => {
    signInAs("user");
    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", { toolIds: [] }),
      context("agent-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.FORBIDDEN });
  });
});

describe("入参复验(契约切面,已落地,预期绿)", () => {
  it("A3 创建载荷非法归一输入无效并携带字段级错误", async () => {
    signInAs(ADMIN_ROLE);
    const invalid = {
      ...VALID_CREATE,
      name: "x".repeat(TOOL_NAME_MAX + 1),
      description: "x".repeat(TOOL_DESCRIPTION_MAX + 1),
      connectionConfig: { transport: "websocket", url: "http://x" },
    };

    const response = await POST(jsonRequest(API_ROUTES.adminTools, "POST", invalid));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    expect(Object.keys(body.fieldErrors)).toEqual(
      expect.arrayContaining(["name", "description", "connectionConfig"]),
    );
  });

  it("A4 状态载荷缺 enabled 归一输入无效", async () => {
    signInAs(ADMIN_ROLE);

    const response = await statePOST(
      jsonRequest(apiAdminToolState("t-1"), "POST", { confirmKick: true }),
      context("t-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.INVALID_INPUT, fieldErrors: { enabled: expect.any(String) } });
  });

  it("A5 工具集载荷 toolIds 非数组归一输入无效", async () => {
    signInAs(ADMIN_ROLE);

    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", { toolIds: "t-1" }),
      context("agent-1"),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
  });

  it("复验与请求契约同源:创建契约拒绝未知 transport", () => {
    const parsed = adminToolCreateSchema.safeParse({
      ...VALID_CREATE,
      connectionConfig: { transport: "grpc", url: "http://x" },
    });

    expect(parsed.success).toBe(false);
  });
});

describe("域码折算透传(服务层桩接,预期绿)", () => {
  it("A6 创建重名工具折算输入无效(业务裁决:重复归一 INVALID_INPUT)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.createMcpTool.mockRejectedValue(new ApiError(API_ERROR.INVALID_INPUT));

    const response = await POST(jsonRequest(API_ROUTES.adminTools, "POST", VALID_CREATE));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.INVALID_INPUT, fieldErrors: {} });
  });

  it("A7 配置含未启用工具折算 TOOL_DISABLED", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateAgentTools.mockRejectedValue(new ApiError(AI_ERROR.TOOL_DISABLED));

    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", { toolIds: ["t-1"] }),
      context("agent-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.TOOL_DISABLED });
  });

  it("A8 配置含缺失工具折算 TOOL_MISSING", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateAgentTools.mockRejectedValue(new ApiError(AI_ERROR.TOOL_MISSING));

    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", { toolIds: ["nope"] }),
      context("agent-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.TOOL_MISSING });
  });

  it("A9 禁用有绑定的工具未携带确认折算 TOOL_KICK_REQUIRED", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.setToolState.mockRejectedValue(new ApiError(AI_ERROR.TOOL_KICK_REQUIRED));

    const response = await statePOST(
      jsonRequest(apiAdminToolState("t-1"), "POST", { enabled: false, confirmKick: false }),
      context("t-1"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.TOOL_KICK_REQUIRED });
  });

  it("A12 创建时框架凭据写链失败归一保存失败(SAVE_FAILED)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.createMcpTool.mockRejectedValue(new Error("agent-service 响应状态 500"));

    const response = await POST(jsonRequest(API_ROUTES.adminTools, "POST", VALID_CREATE));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
  });
});

describe("基本流与业务状态约束(编排断言预留,预期红,等待实现)", () => {
  it("B1 创建 mcp 工具回默认禁用视图(enabled=false)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.createMcpTool.mockResolvedValue({
      id: "t-1",
      category: "mcp",
      key: null,
      name: VALID_CREATE.name,
      description: VALID_CREATE.description,
      enabled: false,
      isTeamDeveloped: true,
      connectionConfig: VALID_CREATE.connectionConfig,
      hasCredential: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const response = await POST(jsonRequest(API_ROUTES.adminTools, "POST", VALID_CREATE));
    const body = await response.json();

    // 断言预留:默认禁用为业务裁决,实现落地后必须为真
    expect(body.ok).toBe(true);
    expect(body.data.enabled).toBe(false);
  });

  it("B3→A14 agent 工具集整组替换:重复提交幂等(结果不变)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateAgentTools.mockResolvedValue(undefined);

    const payload = { toolIds: ["t-1", "t-2"] };
    const first = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", payload),
      context("agent-1"),
    );
    const second = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", payload),
      context("agent-1"),
    );

    expect(first.ok).toBe(true);
    expect((await second.json()).ok).toBe(true);
    expect(serviceMocks.updateAgentTools).toHaveBeenCalledTimes(2);
  });

  it("B5 禁用确认后回视图且绑定清空(编排断言预留)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.setToolState.mockResolvedValue({
      id: "t-1",
      category: "mcp",
      key: null,
      name: VALID_CREATE.name,
      description: "",
      enabled: false,
      isTeamDeveloped: false,
      connectionConfig: VALID_CREATE.connectionConfig,
      hasCredential: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const response = await statePOST(
      jsonRequest(apiAdminToolState("t-1"), "POST", { enabled: false, confirmKick: true }),
      context("t-1"),
    );
    const body = await response.json();

    // 断言预留:踢出后绑定清空需落库断言(真依赖直调,实现期补齐)
    expect(body.ok).toBe(true);
    expect(body.data.enabled).toBe(false);
    // TODO(实现期):真依赖直调重跑——查 agent_tool_binding 无该工具行
    expect(true).toBe(false); // 红占位:落库断言随实现补齐
  });

  it("B6 重新启用后绑定不复原(编排断言预留)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.setToolState.mockResolvedValue({
      id: "t-1",
      category: "mcp",
      key: null,
      name: VALID_CREATE.name,
      description: "",
      enabled: true,
      isTeamDeveloped: false,
      connectionConfig: VALID_CREATE.connectionConfig,
      hasCredential: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    });

    const response = await statePOST(
      jsonRequest(apiAdminToolState("t-1"), "POST", { enabled: true }),
      context("t-1"),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.enabled).toBe(true);
    // TODO(实现期):真依赖直调重跑——查 agent_tool_binding 仍无该工具行
    expect(true).toBe(false); // 红占位:落库断言随实现补齐
  });

  it("B7 禁用后的工具重新配置成功(编排断言预留)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateAgentTools.mockResolvedValue(undefined);

    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools("agent-1"), "PUT", { toolIds: ["t-1"] }),
      context("agent-1"),
    );

    // 断言预留:重启用后允许重新配置(无 TOOL_DISABLED)
    expect((await response.json()).ok).toBe(true);
  });
});

describe("目标数据不存在(契约折算,预期绿)", () => {
  it("A10 编辑不存在的工具归一缺失码(NOT_FOUND)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateTool.mockRejectedValue(new ApiError(API_ERROR.NOT_FOUND));

    const response = await PATCH(
      jsonRequest(apiAdminTool("nope"), "PATCH", { name: "改名" }),
      context("nope"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });

  it("A11 受影响清单查询不存在的工具归一缺失码(NOT_FOUND)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.listAffectedAgents.mockRejectedValue(new ApiError(API_ERROR.NOT_FOUND));

    const response = await affectedAgentsGET(
      getRequest(apiAdminTool("nope").replace("/affected-agents", "/affected-agents")),
      context("nope"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });
});

// 复验组合:状态契约默认值语义(confirmKick 缺省 false)与请求契约同源
describe("契约形状(纯校验,预期绿)", () => {
  it("A4b confirmKick 缺省为 false", () => {
    const parsed = adminToolStateSchema.parse({ enabled: false });

    expect(parsed.confirmKick).toBe(false);
  });
});
