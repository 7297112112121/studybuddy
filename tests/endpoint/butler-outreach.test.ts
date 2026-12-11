/**
 * /api/chat/butler/outreach 端点直调 + 落库真值接口测试:route handler 以
 * Request 直调(不经 HTTP 层),PG 真依赖不桩接(butler_outreach 表);
 * python 内网通道与框架会话/消息侧为外部依赖以 vi.mock 桩接。会话读取
 * 桩接逐例重置;隔离靠唯一造号,afterAll 清理本文件造数。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentSessionMock,
  internalClientMocks,
  agentClientMocks,
  modelConfigMocks,
  publishMocks,
} = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  internalClientMocks: {
    fetchButlerState: vi.fn(),
    deliverButlerHint: vi.fn(),
  },
  agentClientMocks: {
    listSessions: vi.fn(),
    chatCreateSession: vi.fn(),
    listSessionMessages: vi.fn(),
  },
  modelConfigMocks: {
    getChatSessionModelConfig: vi.fn(),
  },
  publishMocks: {
    listAgentPublishStates: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));
vi.mock("@/share/ai/agent-internal-client", () => ({
  fetchButlerState: internalClientMocks.fetchButlerState,
  deliverButlerHint: internalClientMocks.deliverButlerHint,
}));
vi.mock("@/share/ai/agent-client", () => ({
  listSessions: agentClientMocks.listSessions,
  chatCreateSession: agentClientMocks.chatCreateSession,
  listSessionMessages: agentClientMocks.listSessionMessages,
}));
vi.mock("@/feature/model-config/application/usecases/queries", () => ({
  getChatSessionModelConfig: modelConfigMocks.getChatSessionModelConfig,
}));
vi.mock("@/feature/agent-publish/application/usecases/queries", () => ({
  listAgentPublishStates: publishMocks.listAgentPublishStates,
}));

import { POST as postOutreach } from "@/app/api/chat/butler/outreach/route";
import { GET as getUnread } from "@/app/api/chat/butler/outreach/route";
import { POST as postRead } from "@/app/api/chat/butler/outreach/read/route";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { butlerOutreach } from "@/db/schema";

const ORIGIN = "http://localhost";
const API_PATH = `${ORIGIN}/api/chat/butler/outreach`;
const USER_ID_PREFIX = "t30u";

const BUTLER_AGENT_ID = "butler-endpoint-1";
const SESSION_ID = "sess-endpoint-1";

function uniqueUserId(tag: string): string {
  return `${USER_ID_PREFIX}-${tag}-${crypto.randomUUID().slice(0, 6)}`;
}

function sessionFor(userId: string): AuthSession {
  return {
    user: { id: userId, name: "学生", username: userId, role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
}

afterAll(async () => {
  await db
    .delete(butlerOutreach)
    .where(like(butlerOutreach.userId, `${USER_ID_PREFIX}-%`));
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  internalClientMocks.fetchButlerState.mockReset().mockResolvedValue({
    agentId: BUTLER_AGENT_ID,
    userHasAgent: false,
  });
  internalClientMocks.deliverButlerHint.mockReset().mockResolvedValue({});
  agentClientMocks.listSessions
    .mockReset()
    .mockResolvedValue([
      { id: SESSION_ID, name: null, isRunning: false, updatedAt: "" },
    ]);
  agentClientMocks.chatCreateSession.mockReset();
  agentClientMocks.listSessionMessages.mockReset().mockResolvedValue([]);
  modelConfigMocks.getChatSessionModelConfig.mockReset();
  publishMocks.listAgentPublishStates.mockReset().mockResolvedValue([]);
});

describe("POST /api/chat/butler/outreach 触发端点", () => {
  it("投递成功 → ok 臂 delivered,落库触达时间戳", async () => {
    const userId = uniqueUserId("delivered");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));

    const response = await postOutreach(
      new Request(`${API_PATH}`, { method: "POST" }),
    );
    const payload = await response.json();

    expect(payload).toEqual({ ok: true, data: { action: "delivered" } });
    const [row] = await db
      .select()
      .from(butlerOutreach)
      .where(eq(butlerOutreach.userId, userId));
    expect(row?.lastDeliveredAt).not.toBeNull();
  });

  it("已创建伙伴 → ok 臂 skipped_completed,不落触达记录", async () => {
    const userId = uniqueUserId("completed");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    internalClientMocks.fetchButlerState.mockResolvedValue({
      agentId: BUTLER_AGENT_ID,
      userHasAgent: true,
    });

    const response = await postOutreach(
      new Request(`${API_PATH}`, { method: "POST" }),
    );
    const payload = await response.json();

    expect(payload).toEqual({
      ok: true,
      data: { action: "skipped_completed" },
    });
    const rows = await db
      .select()
      .from(butlerOutreach)
      .where(eq(butlerOutreach.userId, userId));
    expect(rows).toHaveLength(0);
  });

  it("无会话 → 未授权(UNAUTHORIZED)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await postOutreach(
      new Request(`${API_PATH}`, { method: "POST" }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.UNAUTHORIZED,
    });
  });
});

describe("GET /api/chat/butler/outreach 未读查询端点", () => {
  it("已投递未读 → ok 臂 hasUnread=true 且携管家 agentId", async () => {
    const userId = uniqueUserId("unread");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    await db.insert(butlerOutreach).values({
      userId,
      lastDeliveredAt: new Date("2026-12-13T20:00:00Z"),
    });

    const response = await getUnread(new Request(`${API_PATH}`));
    const payload = await response.json();

    expect(payload).toEqual({
      ok: true,
      data: { hasUnread: true, agentId: BUTLER_AGENT_ID },
    });
  });

  it("无记录 → ok 臂 hasUnread=false", async () => {
    const userId = uniqueUserId("clean");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));

    const response = await getUnread(new Request(`${API_PATH}`));
    const payload = await response.json();

    expect(payload).toEqual({
      ok: true,
      data: { hasUnread: false, agentId: BUTLER_AGENT_ID },
    });
  });
});

describe("POST /api/chat/butler/outreach/read 已读端点", () => {
  it("标记已读 → 落库 lastReadAt", async () => {
    const userId = uniqueUserId("read");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    await db.insert(butlerOutreach).values({
      userId,
      lastDeliveredAt: new Date("2026-12-13T20:00:00Z"),
    });

    const response = await postRead(
      new Request(`${API_PATH}/read`, { method: "POST" }),
    );

    expect(response.status).toBe(200);
    const [row] = await db
      .select()
      .from(butlerOutreach)
      .where(eq(butlerOutreach.userId, userId));
    expect(row?.lastReadAt).not.toBeNull();
  });
});
