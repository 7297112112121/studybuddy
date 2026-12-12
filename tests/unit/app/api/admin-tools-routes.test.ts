/**
 * admin 工具域 route 壳单元测试(src/app/api/admin/tools 及 [id] 系):
 * 直调 route handler(Request → Response),证 handler 与服务层的接线
 * (入参透传、userId 绑定、cookie 透传)与畸形请求体守卫;权限门控与
 * 入参复验语义归契约切面,编排与落库真依赖归接口轨(全桩相邻下一层)。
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
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock("@/feature/tool/application/usecases/queries", () => serviceMocks);
vi.mock("@/feature/tool/application/usecases/service", () => serviceMocks);
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { PATCH } from "@/app/api/admin/tools/[id]/route";
import { GET as affectedAgentsGET } from "@/app/api/admin/tools/[id]/affected-agents/route";
import { POST as statePOST } from "@/app/api/admin/tools/[id]/state/route";
import { GET, POST } from "@/app/api/admin/tools/route";
import { API_ROUTES, apiAdminTool, apiAdminToolState } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import { type AdminToolView } from "@/feature/tool/validation";

const ORIGIN = "http://localhost";

const TOOL_VIEW: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "查询用户日历空闲时段",
  enabled: true,
  toolGroupKey: "calendar_crud",
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const VALID_CREATE = {
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  isTeamDeveloped: false,
  connectionConfig: { transport: "stdio", command: "docker" },
};

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  Object.values(serviceMocks).forEach((mock) => mock.mockReset());
  const session: AuthSession = {
    user: {
      id: "admin-1",
      name: "管理员",
      username: "admin",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
});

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

describe("GET /api/admin/tools", () => {
  it("工具清单接线:服务层结果原样进成功载荷", async () => {
    serviceMocks.listTools.mockResolvedValue([TOOL_VIEW]);

    const response = await GET(getRequest(API_ROUTES.adminTools));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: [TOOL_VIEW] });
    expect(serviceMocks.listTools).toHaveBeenCalledTimes(1);
  });
});

describe("POST /api/admin/tools", () => {
  it("创建接线:解析后的载荷与当前管理员 id 透传服务层", async () => {
    serviceMocks.createMcpTool.mockResolvedValue(TOOL_VIEW);

    const response = await POST(
      jsonRequest(API_ROUTES.adminTools, "POST", VALID_CREATE),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: TOOL_VIEW });
    expect(serviceMocks.createMcpTool).toHaveBeenCalledWith(
      VALID_CREATE,
      "admin-1",
    );
  });

  it("畸形请求体:归一输入无效而非抛出", async () => {
    const response = await POST(
      new Request(`${ORIGIN}${API_ROUTES.adminTools}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "not-json",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    expect(serviceMocks.createMcpTool).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/admin/tools/[id]", () => {
  it("编辑接线:动态段 id 与解析载荷透传服务层", async () => {
    serviceMocks.updateTool.mockResolvedValue(TOOL_VIEW);

    const response = await PATCH(
      jsonRequest(apiAdminTool("tool-1"), "PATCH", { name: "改名" }),
      context("tool-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: TOOL_VIEW });
    expect(serviceMocks.updateTool).toHaveBeenCalledWith("tool-1", {
      name: "改名",
    });
  });
});

describe("POST /api/admin/tools/[id]/state", () => {
  it("启停接线:动态段 id、载荷与操作者 id 透传服务层", async () => {
    serviceMocks.setToolState.mockResolvedValue(TOOL_VIEW);

    const response = await statePOST(
      jsonRequest(apiAdminToolState("tool-1"), "POST", {
        enabled: false,
        confirmKick: true,
      }),
      context("tool-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: TOOL_VIEW });
    expect(serviceMocks.setToolState).toHaveBeenCalledWith(
      "tool-1",
      { enabled: false, confirmKick: true },
      "admin-1",
    );
  });
});

describe("GET /api/admin/tools/[id]/affected-agents", () => {
  it("受影响名单接线:动态段 id 与 cookie 头透传服务层", async () => {
    serviceMocks.listAffectedAgents.mockResolvedValue({
      agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const response = await affectedAgentsGET(
      getRequest(`${apiAdminTool("tool-1")}/affected-agents`),
      context("tool-1"),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
    });
    expect(serviceMocks.listAffectedAgents).toHaveBeenCalledWith("tool-1", "");
  });
});
