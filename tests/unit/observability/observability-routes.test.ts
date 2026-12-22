/**
 * 观测域 route 壳单元测试:直调 route handler,桩接会话读取与相邻
 * usecase,覆盖内部写端点令牌/载荷/落库失败分支与管理员读端点接线。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentSessionMock,
  recordModelCallMock,
  listObservabilitySessionsMock,
  getObservabilitySessionCallsMock,
  getObservabilityUsageSummaryMock,
} = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  recordModelCallMock: vi.fn(),
  listObservabilitySessionsMock: vi.fn(),
  getObservabilitySessionCallsMock: vi.fn(),
  getObservabilityUsageSummaryMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));
vi.mock("@/feature/observability/application/usecases/service", () => ({
  recordModelCall: recordModelCallMock,
}));
vi.mock("@/feature/observability/application/usecases/queries", () => ({
  listObservabilitySessions: listObservabilitySessionsMock,
  getObservabilitySessionCalls: getObservabilitySessionCallsMock,
  getObservabilityUsageSummary: getObservabilityUsageSummaryMock,
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { API_ERROR, ApiError } from "@/config/error";
import { API_ROUTES, apiAdminObservabilitySessionCalls } from "@/config/routes";
import { POST as internalPost } from "@/app/api/internal/observability/calls/route";
import { GET as adminSessionsGet } from "@/app/api/admin/observability/sessions/route";
import { GET as adminCallsGet } from "@/app/api/admin/observability/sessions/[sessionId]/calls/route";
import { GET as adminUsageGet } from "@/app/api/admin/observability/usage/route";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type {
  ModelCallSnapshot,
  ObservabilitySessionCallsView,
  ObservabilitySessionView,
  ObservabilityUsageSummary,
} from "@/feature/observability/validation";

const ORIGIN = "http://localhost";
const SERVICE_TOKEN = "service-token-test";

const SNAPSHOT: ModelCallSnapshot = {
  callId: "call-1",
  source: "grading",
  sessionKey: "grading-1",
  userId: "user-1",
  agentId: "agent-1",
  model: "deepseek-chat",
  inputTokens: 120,
  outputTokens: 80,
  startedAt: "2026-12-22T10:00:00.000Z",
  completedAt: "2026-12-22T10:00:02.000Z",
  status: "complete",
  missingParts: [],
  input: {
    messages: [{ role: "user", blocks: [{ type: "text", text: "题目" }] }],
    toolDefinitions: [],
  },
  output: {
    blocks: [{ type: "text", text: "点评" }],
    finishReason: "completed",
  },
};

const SESSION: ObservabilitySessionView = {
  id: "session-1",
  source: "chat",
  userId: "user-1",
  userName: "小明",
  agentId: "agent-1",
  lastCallAt: "2026-12-22T10:00:03.000Z",
};

const CALLS_VIEW: ObservabilitySessionCallsView = {
  session: SESSION,
  calls: [
    {
      id: "row-1",
      callId: "call-1",
      sequence: 1,
      model: "deepseek-chat",
      status: "complete",
      missingParts: [],
      startedAt: "2026-12-22T10:00:00.000Z",
      completedAt: "2026-12-22T10:00:03.000Z",
      inputTokens: 120,
      outputTokens: 80,
      input: SNAPSHOT.input,
      output: SNAPSHOT.output,
    },
  ],
};

const USAGE_SUMMARY: ObservabilityUsageSummary = {
  bySource: [
    {
      source: "chat",
      inputTokens: 160,
      outputTokens: 100,
      totalTokens: 260,
      countedCalls: 2,
      uncountedCalls: 1,
    },
    {
      source: "grading",
      inputTokens: 10,
      outputTokens: 5,
      totalTokens: 15,
      countedCalls: 1,
      uncountedCalls: 0,
    },
    {
      source: "memory",
      inputTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
      countedCalls: 0,
      uncountedCalls: 0,
    },
  ],
  byModel: [
    {
      model: "deepseek-chat",
      inputTokens: 120,
      outputTokens: 80,
      totalTokens: 200,
      countedCalls: 1,
      uncountedCalls: 0,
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

function internalRequest(bodyText: string, token?: string): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (token !== undefined) headers["x-service-token"] = token;
  return new Request(`${ORIGIN}${API_ROUTES.internalObservabilityCalls}`, {
    method: "POST",
    headers,
    body: bodyText,
  });
}

function request(path: string): Request {
  return new Request(`${ORIGIN}${path}`);
}

function context(sessionId: string): {
  params: Promise<{ sessionId: string }>;
} {
  return { params: Promise.resolve({ sessionId }) };
}

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  recordModelCallMock.mockReset();
  listObservabilitySessionsMock.mockReset();
  getObservabilitySessionCallsMock.mockReset();
  getObservabilityUsageSummaryMock.mockReset();
  process.env.AGENT_SERVICE_TOKEN = SERVICE_TOKEN;
});

describe("内部写端点", () => {
  it("缺少或错误服务令牌时返回未授权", async () => {
    const missing = await internalPost(
      internalRequest(JSON.stringify(SNAPSHOT)),
    );
    expect(missing.status).toBe(401);

    const wrong = await internalPost(
      internalRequest(JSON.stringify(SNAPSHOT), "wrong-token"),
    );
    expect(wrong.status).toBe(401);
    expect(recordModelCallMock).not.toHaveBeenCalled();
  });

  it("请求体不是合法 JSON 时返回输入无效", async () => {
    const response = await internalPost(internalRequest("{", SERVICE_TOKEN));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
  });

  it("快照契约不通过时返回输入无效且不写入", async () => {
    const invalid = {
      ...SNAPSHOT,
      status: "incomplete",
      missingParts: [],
    };
    const response = await internalPost(
      internalRequest(JSON.stringify(invalid), SERVICE_TOKEN),
    );

    expect(response.status).toBe(400);
    expect(recordModelCallMock).not.toHaveBeenCalled();
  });

  it("合法快照写入成功后返回无载荷成功", async () => {
    recordModelCallMock.mockResolvedValue(undefined);

    const response = await internalPost(
      internalRequest(JSON.stringify(SNAPSHOT), SERVICE_TOKEN),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ ok: true });
    expect(recordModelCallMock).toHaveBeenCalledWith(SNAPSHOT);
  });

  it("写入异常时归一保存失败", async () => {
    recordModelCallMock.mockRejectedValue(new Error("db down"));

    const response = await internalPost(
      internalRequest(JSON.stringify(SNAPSHOT), SERVICE_TOKEN),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.SAVE_FAILED,
    });
  });
});

describe("管理员会话列表端点", () => {
  it("管理员查询返回会话列表", async () => {
    signInAs(ADMIN_ROLE);
    listObservabilitySessionsMock.mockResolvedValue([SESSION]);

    const response = await adminSessionsGet(
      request(API_ROUTES.adminObservabilitySessions),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: [SESSION],
    });
  });

  it("未登录与普通用户被拒绝", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const unauthorized = await adminSessionsGet(
      request(API_ROUTES.adminObservabilitySessions),
    );
    expect(unauthorized.status).toBe(401);

    signInAs("user");
    const forbidden = await adminSessionsGet(
      request(API_ROUTES.adminObservabilitySessions),
    );
    expect(forbidden.status).toBe(403);
  });

  it("查询异常时归一加载失败", async () => {
    signInAs(ADMIN_ROLE);
    listObservabilitySessionsMock.mockRejectedValue(new Error("db down"));

    const response = await adminSessionsGet(
      request(API_ROUTES.adminObservabilitySessions),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    });
  });
});

describe("管理员会话调用记录端点", () => {
  it("管理员查询返回会话调用记录", async () => {
    signInAs(ADMIN_ROLE);
    getObservabilitySessionCallsMock.mockResolvedValue(CALLS_VIEW);

    const response = await adminCallsGet(
      request(apiAdminObservabilitySessionCalls("session-1")),
      context("session-1"),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: CALLS_VIEW,
    });
    expect(getObservabilitySessionCallsMock).toHaveBeenCalledWith("session-1");
  });

  it("会话不存在时返回未找到", async () => {
    signInAs(ADMIN_ROLE);
    getObservabilitySessionCallsMock.mockRejectedValue(
      new ApiError(API_ERROR.NOT_FOUND),
    );

    const response = await adminCallsGet(
      request(apiAdminObservabilitySessionCalls("missing")),
      context("missing"),
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
  });
});

describe("管理员用量汇总端点", () => {
  it("管理员查询返回按来源与按模型汇总", async () => {
    signInAs(ADMIN_ROLE);
    getObservabilityUsageSummaryMock.mockResolvedValue(USAGE_SUMMARY);

    const response = await adminUsageGet(
      request(API_ROUTES.adminObservabilityUsage),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      ok: true,
      data: USAGE_SUMMARY,
    });
    expect(getObservabilityUsageSummaryMock).toHaveBeenCalledTimes(1);
  });

  it("未登录与普通用户被拒绝且不查询汇总", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const unauthorized = await adminUsageGet(
      request(API_ROUTES.adminObservabilityUsage),
    );
    expect(unauthorized.status).toBe(401);

    signInAs("user");
    const forbidden = await adminUsageGet(
      request(API_ROUTES.adminObservabilityUsage),
    );
    expect(forbidden.status).toBe(403);
    expect(getObservabilityUsageSummaryMock).not.toHaveBeenCalled();
  });

  it("查询异常时归一加载失败", async () => {
    signInAs(ADMIN_ROLE);
    getObservabilityUsageSummaryMock.mockRejectedValue(new Error("db down"));

    const response = await adminUsageGet(
      request(API_ROUTES.adminObservabilityUsage),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      ok: false,
      error: API_ERROR.LOAD_FAILED,
    });
  });
});
