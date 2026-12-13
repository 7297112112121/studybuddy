/**
 * admin 工具组 route 壳单元测试(src/app/api/admin/tool-groups/[groupKey]
 * 系):直调 route handler,证 handler 与组级 service 的接线(组键动态段、
 * 载荷与操作者 id 透传)与畸形请求体守卫;编排与落库真依赖归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, serviceMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  serviceMocks: {
    setToolGroupState: vi.fn(),
    listToolGroupAffectedAgents: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock("@/feature/tool/application/usecases/service", () => serviceMocks);
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { POST as groupStatePOST } from "@/app/api/admin/tool-groups/[groupKey]/state/route";
import { GET as groupAffectedGET } from "@/app/api/admin/tool-groups/[groupKey]/affected-agents/route";
import { API_ROUTES, apiAdminToolGroupState } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import {
  type AdminToolGroupView,
  TOOL_GROUP_CALENDAR_CRUD,
} from "@/feature/tool/validation";

const ORIGIN = "http://localhost";

const GROUP_VIEW: AdminToolGroupView = {
  groupKey: TOOL_GROUP_CALENDAR_CRUD,
  name: "日程CRUD",
  memberToolIds: ["tool-1", "tool-2", "tool-3", "tool-4"],
  enabled: true,
};

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  serviceMocks.setToolGroupState.mockReset();
  serviceMocks.listToolGroupAffectedAgents.mockReset();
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

function jsonRequest(path: string, method: string, body: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context(groupKey: string): { params: Promise<{ groupKey: string }> } {
  return { params: Promise.resolve({ groupKey }) };
}

describe("POST /api/admin/tool-groups/[groupKey]/state(S-12)", () => {
  it("启停接线:动态段组键、载荷与操作者 id 透传服务层", async () => {
    serviceMocks.setToolGroupState.mockResolvedValue(GROUP_VIEW);

    const response = await groupStatePOST(
      jsonRequest(apiAdminToolGroupState(TOOL_GROUP_CALENDAR_CRUD), "POST", {
        enabled: false,
        confirmKick: true,
      }),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: GROUP_VIEW });
    expect(serviceMocks.setToolGroupState).toHaveBeenCalledWith(
      TOOL_GROUP_CALENDAR_CRUD,
      { enabled: false, confirmKick: true },
      "admin-1",
    );
  });

  it("畸形请求体:归一输入无效而非抛出", async () => {
    const response = await groupStatePOST(
      jsonRequest(
        apiAdminToolGroupState(TOOL_GROUP_CALENDAR_CRUD),
        "POST",
        "not-json",
      ),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    expect(serviceMocks.setToolGroupState).not.toHaveBeenCalled();
  });
});

describe("GET /api/admin/tool-groups/[groupKey]/affected-agents", () => {
  it("受影响名单接线:动态段组键与 cookie 头透传服务层", async () => {
    serviceMocks.listToolGroupAffectedAgents.mockResolvedValue({
      agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
    });

    const response = await groupAffectedGET(
      new Request(
        `${ORIGIN}${API_ROUTES.adminAgents}/../api/admin/tool-groups/${TOOL_GROUP_CALENDAR_CRUD}/affected-agents`,
        { method: "GET" },
      ),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      data: { agents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }] },
    });
    expect(serviceMocks.listToolGroupAffectedAgents).toHaveBeenCalledWith(
      TOOL_GROUP_CALENDAR_CRUD,
      "",
    );
  });
});
