/**
 * AXY-59 观测域接口契约测试：模型调用快照内部写端点与管理员只读端点
 * 的权限、入参复验与错误归一。直接调用 route handler；会话读取与业务
 * 编排按端点族既有样本桩接，业务实现落地后由真实链补证。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentSessionMock,
  recordModelCallMock,
  listObservabilitySessionsMock,
  getObservabilitySessionCallsMock,
} = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  recordModelCallMock: vi.fn(),
  listObservabilitySessionsMock: vi.fn(),
  getObservabilitySessionCallsMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/feature/observability/application/usecases/service", () => ({
  recordModelCall: recordModelCallMock,
  cleanupExpiredObservability: vi.fn(),
}));

vi.mock("@/feature/observability/application/usecases/queries", () => ({
  listObservabilitySessions: listObservabilitySessionsMock,
  getObservabilitySessionCalls: getObservabilitySessionCallsMock,
}));

import { ApiError, API_ERROR } from "@/config/error";
import { API_ROUTES, apiAdminObservabilitySessionCalls } from "@/config/routes";
import { POST as postInternalCall } from "@/app/api/internal/observability/calls/route";
import { GET as getAdminSessions } from "@/app/api/admin/observability/sessions/route";
import { GET as getAdminSessionCalls } from "@/app/api/admin/observability/sessions/[sessionId]/calls/route";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type {
  ModelCallSnapshot,
  ObservabilitySessionCallsView,
  ObservabilitySessionView,
} from "@/feature/observability/validation";

const ORIGIN = "http://localhost";

const SESSION_VIEW: ObservabilitySessionView = {
  id: "session-id-1",
  source: "chat",
  userId: "user-1",
  userName: "小明",
  agentId: "agent-1",
  lastCallAt: "2026-12-22T10:00:03.000Z",
};

const SNAPSHOT: ModelCallSnapshot = {
  callId: "call-1",
  source: "chat",
  sessionKey: "chat-session-1",
  userId: "user-1",
  agentId: "agent-1",
  model: "deepseek-chat",
  startedAt: "2026-12-22T10:00:00.000Z",
  completedAt: "2026-12-22T10:00:03.000Z",
  status: "complete",
  missingParts: [],
  input: {
    messages: [
      {
        role: "system",
        blocks: [{ type: "text", text: "你是学习助手" }],
      },
      {
        role: "user",
        blocks: [{ type: "text", text: "什么是导数？" }],
      },
    ],
    toolDefinitions: [],
  },
  output: {
    blocks: [{ type: "text", text: "导数是函数的变化率。" }],
    finishReason: "completed",
  },
};

const CALLS_VIEW: ObservabilitySessionCallsView = {
  session: SESSION_VIEW,
  calls: [
    {
      id: "call-row-1",
      callId: "call-1",
      sequence: 1,
      model: "deepseek-chat",
      status: "complete",
      missingParts: [],
      startedAt: "2026-12-22T10:00:00.000Z",
      completedAt: "2026-12-22T10:00:03.000Z",
      input: SNAPSHOT.input,
      output: SNAPSHOT.output,
    },
  ],
};

function signInAs(role: string): void {
  const session: AuthSession = {
    user: { id: "admin-1", name: "管理员", username: "admin", role },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function internalPostRequest(body: unknown, token?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (token !== undefined) headers["x-service-token"] = token;
  return new Request(`${ORIGIN}${API_ROUTES.internalObservabilityCalls}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function adminSessionsRequest(): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminObservabilitySessions}`);
}

function adminCallsRequest(sessionId: string): Request {
  return new Request(
    `${ORIGIN}${apiAdminObservabilitySessionCalls(sessionId)}`,
  );
}

function sessionContext(sessionId: string): {
  params: Promise<{ sessionId: string }>;
} {
  return { params: Promise.resolve({ sessionId }) };
}

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  recordModelCallMock.mockReset();
  listObservabilitySessionsMock.mockReset();
  getObservabilitySessionCallsMock.mockReset();
  process.env.AGENT_SERVICE_TOKEN = "service-token-test";
});

describe("POST /api/internal/observability/calls", () => {
  it("缺少服务令牌时拒绝上报", async () => {
    const response = await postInternalCall(internalPostRequest(SNAPSHOT));

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
    expect(recordModelCallMock).not.toHaveBeenCalled();
  });

  it("服务令牌有效且快照合法时写入并返回成功", async () => {
    recordModelCallMock.mockResolvedValue(undefined);

    const response = await postInternalCall(
      internalPostRequest(SNAPSHOT, "service-token-test"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(recordModelCallMock).toHaveBeenCalledWith(SNAPSHOT);
  });

  it("完整性状态与缺失项矛盾时返回输入无效", async () => {
    const invalid = {
      ...SNAPSHOT,
      status: "incomplete" as const,
      missingParts: [] as const,
    };

    const response = await postInternalCall(
      internalPostRequest(invalid, "service-token-test"),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
    expect(recordModelCallMock).not.toHaveBeenCalled();
  });

  it("快照来源非法或缺少必填标识时返回输入无效", async () => {
    const invalid = { ...SNAPSHOT, callId: "", source: "embedding" };

    const response = await postInternalCall(
      internalPostRequest(invalid, "service-token-test"),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
    expect(recordModelCallMock).not.toHaveBeenCalled();
  });

  it("写入失败时归一保存失败", async () => {
    recordModelCallMock.mockRejectedValue(new Error("db down"));

    const response = await postInternalCall(
      internalPostRequest(SNAPSHOT, "service-token-test"),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.SAVE_FAILED,
    });
  });
});

describe("GET /api/admin/observability/sessions", () => {
  it("未登录访问返回未授权", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await getAdminSessions(adminSessionsRequest());

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
  });

  it("普通用户访问返回禁止访问且不查询数据", async () => {
    signInAs("user");

    const response = await getAdminSessions(adminSessionsRequest());

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.FORBIDDEN,
    });
    expect(listObservabilitySessionsMock).not.toHaveBeenCalled();
  });

  it("管理员访问返回全部用户观测会话列表", async () => {
    signInAs(ADMIN_ROLE);
    listObservabilitySessionsMock.mockResolvedValue([SESSION_VIEW]);

    const response = await getAdminSessions(adminSessionsRequest());

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: [SESSION_VIEW],
    });
  });

  it("查询失败时归一加载失败", async () => {
    signInAs(ADMIN_ROLE);
    listObservabilitySessionsMock.mockRejectedValue(new Error("db down"));

    const response = await getAdminSessions(adminSessionsRequest());

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    });
  });
});

describe("GET /api/admin/observability/sessions/:sessionId/calls", () => {
  it("管理员访问返回会话内模型调用记录", async () => {
    signInAs(ADMIN_ROLE);
    getObservabilitySessionCallsMock.mockResolvedValue(CALLS_VIEW);

    const response = await getAdminSessionCalls(
      adminCallsRequest("session-id-1"),
      sessionContext("session-id-1"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: CALLS_VIEW,
    });
    expect(getObservabilitySessionCallsMock).toHaveBeenCalledWith(
      "session-id-1",
    );
  });

  it("会话不存在或已被清理时返回未找到", async () => {
    signInAs(ADMIN_ROLE);
    getObservabilitySessionCallsMock.mockRejectedValue(
      new ApiError(API_ERROR.NOT_FOUND),
    );

    const response = await getAdminSessionCalls(
      adminCallsRequest("missing-session"),
      sessionContext("missing-session"),
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
  });
});
