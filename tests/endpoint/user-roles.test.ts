/**
 * /api/chat/user-roles 端点直调 + 落库真值接口测试:route handler 以
 * Request 直调(不经 HTTP 层),PG 真依赖不桩接;框架 agent 侧(python
 * 服务)为外部依赖以 vi.mock 桩接。会话读取桩接逐例重置;隔离靠唯一
 * 造号,afterAll 清理本文件造数。
 */
import { eq, like } from "drizzle-orm";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { getCurrentSessionMock, agentClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    userCreateAgent: vi.fn(),
    userUpdateAgent: vi.fn(),
    userDeleteAgent: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => ({
  userCreateAgent: agentClientMocks.userCreateAgent,
  userUpdateAgent: agentClientMocks.userUpdateAgent,
  userDeleteAgent: agentClientMocks.userDeleteAgent,
}));

import { GET, POST } from "@/app/api/chat/user-roles/route";
import { DELETE, PATCH } from "@/app/api/chat/user-roles/[agentId]/route";
import { API_ROUTES, apiChatUserRole } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { position, userRole } from "@/db/schema";
import { USER_ROLE_ERROR } from "@/feature/user-role/error";
import {
  USER_ROLE_NAME_MAX,
  USER_ROLE_PROMPT_MAX,
} from "@/feature/user-role/validation";

const ORIGIN = "http://localhost";
const USER_ID_PREFIX = "t27u";

const POSITION_ID = "00000000-0000-4000-8000-000000000001";

function uniqueUserId(tag: string): string {
  return `${USER_ID_PREFIX}-${tag}-${crypto.randomUUID().slice(0, 6)}`;
}

function sessionFor(userId: string): AuthSession {
  return {
    user: { id: userId, name: "学生", username: userId, role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
}

function jsonRequest(path: string, method: string, body?: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

beforeAll(async () => {
  // 前置造号:职位直插最小字段(名称唯一前缀造号;id 残留冲突时跳过,
  // 收尾按 id 清理)
  await db
    .insert(position)
    .values({
      id: POSITION_ID,
      name: `${USER_ID_PREFIX}-职位-${crypto.randomUUID().slice(0, 8)}`,
      basePrompt: "职位底稿提示词",
    })
    .onConflictDoNothing();
});

afterAll(async () => {
  // 清理本文件造数(按归属用户前缀,含历史红跑残留;职位按 id)
  await db.delete(userRole).where(like(userRole.userId, `${USER_ID_PREFIX}-%`));
  await db.delete(position).where(eq(position.id, POSITION_ID));
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  for (const mock of Object.values(agentClientMocks)) {
    mock.mockReset();
  }
});

describe("无会话归一", () => {
  it.each([
    ["列表", () => GET(jsonRequest(API_ROUTES.chatUserRoles, "GET"))],
    [
      "创建",
      () =>
        POST(
          jsonRequest(API_ROUTES.chatUserRoles, "POST", {
            positionId: POSITION_ID,
            name: "角色甲",
            prompt: "提示词",
          }),
        ),
    ],
    [
      "修改",
      () =>
        PATCH(
          jsonRequest(apiChatUserRole("agent-1"), "PATCH", { name: "新名" }),
          { params: Promise.resolve({ agentId: "agent-1" }) },
        ),
    ],
    [
      "删除",
      () =>
        DELETE(jsonRequest(apiChatUserRole("agent-1"), "DELETE"), {
          params: Promise.resolve({ agentId: "agent-1" }),
        }),
    ],
  ])("%s 端点无有效会话时归一未授权", async (_name, call) => {
    getCurrentSessionMock.mockResolvedValue(null);
    const response = (await call()) as Response;
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
  });
});

describe("创建端点(POST)", () => {
  it("入参过不了校验时归一输入无效且携带字段级错误,不产生角色", async () => {
    // TODO 断言预留:名称超限 → INVALID_INPUT + fieldErrors.name 非空,
    // 库内按归属用户裸读为空
    const userId = uniqueUserId("invalid");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    const response = await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "名".repeat(USER_ROLE_NAME_MAX + 1),
        prompt: "提示词",
      }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      error: string;
      fieldErrors: Record<string, string[]>;
    };
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe(API_ERROR.INVALID_INPUT);
    expect(payload.fieldErrors.name).toBeTruthy();
    const rows = await db
      .select()
      .from(userRole)
      .where(eq(userRole.userId, userId));
    expect(rows).toHaveLength(0);
  });

  it("引用的职位不存在时归一职位缺失码", async () => {
    // TODO 断言预留:期望 error 为 USER_ROLE_ERROR.POSITION_MISSING
    const userId = uniqueUserId("posmissing");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    const response = await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: "00000000-0000-4000-8000-00000000ffff",
        name: "角色甲",
        prompt: "提示词",
      }),
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({
      ok: false,
      error: USER_ROLE_ERROR.POSITION_MISSING,
    });
  });

  it("创建成功后角色入本人列表且库内真值可读回", async () => {
    // TODO 断言预留:框架创建桩接成功 → 响应 data 含 agentId;裸读
    // user_role 行以字面值断言 userId/positionId/name/prompt;
    // 随后 GET 列表含该角色
    const userId = uniqueUserId("create");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    agentClientMocks.userCreateAgent.mockResolvedValue({ id: "agent-new-1" });
    const response = await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "角色甲",
        prompt: "提示词",
      }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      data: { agentId: string };
    };
    expect(payload.ok).toBe(true);
    expect(payload.data.agentId).toBe("agent-new-1");
    const [row] = await db
      .select()
      .from(userRole)
      .where(eq(userRole.userId, userId));
    expect(row).toMatchObject({
      agentId: "agent-new-1",
      userId,
      positionId: POSITION_ID,
      name: "角色甲",
      prompt: "提示词",
    });
    const listResponse = await GET(
      jsonRequest(API_ROUTES.chatUserRoles, "GET"),
    );
    const listPayload = (await listResponse.json()) as {
      ok: boolean;
      data: Array<{ agentId: string; name: string; positionId: string }>;
    };
    expect(listPayload.ok).toBe(true);
    expect(listPayload.data).toHaveLength(1);
    expect(listPayload.data[0]).toMatchObject({
      agentId: "agent-new-1",
      positionId: POSITION_ID,
      name: "角色甲",
    });
  });

  it(`提示词超 ${USER_ROLE_PROMPT_MAX} 字时拒绝且不生效`, async () => {
    const userId = uniqueUserId("toolong");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    const response = await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "角色甲",
        prompt: "词".repeat(USER_ROLE_PROMPT_MAX + 1),
      }),
    );
    const payload = (await response.json()) as { ok: boolean };
    expect(payload.ok).toBe(false);
    expect(agentClientMocks.userCreateAgent).not.toHaveBeenCalled();
  });

  it("同一职位再创建等同修改原角色,库内不产生第二个", async () => {
    // TODO 断言预留:先创建成功,再以同职位创建 → 期望走修改路径,
    // 裸读 user_role 按 (userId, positionId) 恰一行,名称为新名
    const userId = uniqueUserId("recreate");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    agentClientMocks.userCreateAgent.mockResolvedValue({ id: "agent-new-2" });
    const firstResponse = await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "角色甲",
        prompt: "提示词",
      }),
    );
    expect(((await firstResponse.json()) as { ok: boolean }).ok).toBe(true);
    const secondResponse = await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "角色乙",
        prompt: "新提示词",
      }),
    );
    const secondPayload = (await secondResponse.json()) as {
      ok: boolean;
      data: { agentId: string };
    };
    expect(secondPayload.ok).toBe(true);
    expect(secondPayload.data.agentId).toBe("agent-new-2");
    expect(agentClientMocks.userCreateAgent).toHaveBeenCalledTimes(1);
    expect(agentClientMocks.userUpdateAgent).toHaveBeenCalledTimes(1);
    const rows = await db
      .select()
      .from(userRole)
      .where(eq(userRole.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      agentId: "agent-new-2",
      positionId: POSITION_ID,
      name: "角色乙",
      prompt: "新提示词",
    });
  });
});

describe("修改与删除端点([agentId])", () => {
  it("他人角色不可改不可删:归一未找到且原数据未动", async () => {
    // TODO 断言预留:归属用户甲创建角色,用户乙 PATCH/DELETE → 响应
    // NOT_FOUND;裸读原行名称/提示词保持字面值不变
    const ownerUserId = uniqueUserId("owner");
    const otherUserId = uniqueUserId("other");
    getCurrentSessionMock.mockResolvedValue(sessionFor(ownerUserId));
    agentClientMocks.userCreateAgent.mockResolvedValue({ id: "agent-owned-1" });
    await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "角色甲",
        prompt: "提示词",
      }),
    );
    getCurrentSessionMock.mockResolvedValue(sessionFor(otherUserId));
    const patchResponse = await PATCH(
      jsonRequest(apiChatUserRole("agent-owned-1"), "PATCH", {
        name: "篡改名",
      }),
      { params: Promise.resolve({ agentId: "agent-owned-1" }) },
    );
    expect(
      (await patchResponse.json()) as { ok: boolean; error: string },
    ).toMatchObject({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
    const deleteResponse = await DELETE(
      jsonRequest(apiChatUserRole("agent-owned-1"), "DELETE"),
      { params: Promise.resolve({ agentId: "agent-owned-1" }) },
    );
    expect(
      (await deleteResponse.json()) as { ok: boolean; error: string },
    ).toMatchObject({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
    const [row] = await db
      .select()
      .from(userRole)
      .where(eq(userRole.agentId, "agent-owned-1"));
    expect(row).toMatchObject({ name: "角色甲", prompt: "提示词" });
  });

  it("删除成功后角色从列表消失且框架 agent 删除被触发", async () => {
    // TODO 断言预留:归属用户删除自己的角色 → 响应成功;裸读角色行为空;
    // userDeleteAgent 桩以同一 agentId 被调用(级联删会话)
    const userId = uniqueUserId("delete");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId));
    agentClientMocks.userCreateAgent.mockResolvedValue({ id: "agent-del-1" });
    await POST(
      jsonRequest(API_ROUTES.chatUserRoles, "POST", {
        positionId: POSITION_ID,
        name: "角色甲",
        prompt: "提示词",
      }),
    );
    const deleteResponse = await DELETE(
      jsonRequest(apiChatUserRole("agent-del-1"), "DELETE"),
      { params: Promise.resolve({ agentId: "agent-del-1" }) },
    );
    const deletePayload = (await deleteResponse.json()) as { ok: boolean };
    expect(deletePayload.ok).toBe(true);
    const rows = await db
      .select()
      .from(userRole)
      .where(eq(userRole.agentId, "agent-del-1"));
    expect(rows).toHaveLength(0);
    expect(agentClientMocks.userDeleteAgent).toHaveBeenCalledTimes(1);
    expect(agentClientMocks.userDeleteAgent).toHaveBeenCalledWith(
      "agent-del-1",
      expect.any(String),
    );
    const listResponse = await GET(
      jsonRequest(API_ROUTES.chatUserRoles, "GET"),
    );
    const listPayload = (await listResponse.json()) as {
      ok: boolean;
      data: Array<{ agentId: string }>;
    };
    expect(listPayload.ok).toBe(true);
    expect(listPayload.data).toEqual([]);
  });
});
