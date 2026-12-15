/**
 * /api/internal/classroom/confirm-requests 与 DELETE
 * /api/classroom/codes/{id} 携确认 id 端点接口测试(AXY-39,S-5/E-6/E-7):
 * 直接调用 route handler(Request → Response),真实 Postgres + Redis。
 * getCurrentSession 桩接(逐例重置);断言以 HTTP 状态码 + body 判别;落库
 * 以裸读 classroomCode/classroomRunRecord/classroomState 表、缓存以裸读
 * Redis 为期望来源(禁由被测层推导);越权直证带库内回读(拒绝之外,原数据
 * 未动);删除级联运行记录(D-15)与指针清空双断言。形态对齐
 * plan-confirm.test.ts(AXY-41)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { POST as classroomConfirmRequestPOST } from "@/app/api/internal/classroom/confirm-requests/route";
import {
  DELETE as deleteCodeDELETE,
  GET as getCodeGET,
} from "@/app/api/classroom/codes/[codeId]/route";
import { POST as createCodePOST } from "@/app/api/classroom/codes/route";
import { POST as confirmDeletePOST } from "@/app/api/calendar/confirm-delete/route";
import {
  API_ROUTES,
  apiClassroomCode,
} from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { redis } from "@/config/redis";
import {
  classroomCode,
  classroomRunRecord,
  classroomState,
  user,
} from "@/db/schema";

const ORIGIN = "http://localhost";
const TOKEN = process.env.AGENT_SERVICE_TOKEN ?? "test-service-token";

afterAll(async () => {
  await db.$client.end();
  redis.disconnect();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "del", username: "del", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `classroom-del-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `课堂删除接口-${tag}`,
    email: `${id}@classroom.del.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

function codeRowsOf(userId: string) {
  return db
    .select()
    .from(classroomCode)
    .where(eq(classroomCode.userId, userId));
}

async function createCode(userId: string, name: string): Promise<string> {
  signIn(userId);
  const response = await createCodePOST(
    new Request(`http://localhost${API_ROUTES.classroomCodes}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }),
  );
  expect(response.status).toBe(200);
  const rows = await codeRowsOf(userId);
  return rows.filter((r) => r.name === name)[0]!.id;
}

/** 直插运行记录(级联删除断言的期望来源,AXY-38 每份滚动保留)。 */
async function insertRunRecord(codeId: string): Promise<void> {
  await db.insert(classroomRunRecord).values({
    codeId,
    language: "python",
    status: "completed",
    stdout: "1",
    stderr: null,
    durationMs: 100,
  });
}

/** 直插上次打开指针指向该份(删除清指针断言的期望来源)。 */
async function insertLastOpened(userId: string, codeId: string): Promise<void> {
  await db
    .insert(classroomState)
    .values({ userId, lastOpenedCodeId: codeId, updatedAt: new Date() });
}

function internalRequest(body: unknown, token = TOKEN): Request {
  return new Request(
    `http://localhost${API_ROUTES.internalClassroomConfirmRequests}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-service-token": token,
      },
      body: JSON.stringify(body),
    },
  );
}

function markConfirmedRequest(requestId: string): Request {
  return new Request(`http://localhost${API_ROUTES.calendarConfirmDelete}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId }),
  });
}

function deleteCodeRequest(codeId: string, requestId?: string): Request {
  const url = new URL(`${ORIGIN}${apiClassroomCode(codeId)}`);
  if (requestId !== undefined) {
    url.searchParams.set("confirmRequestId", requestId);
  }
  return new Request(url, { method: "DELETE" });
}

async function createConfirmRequest(
  userId: string,
  codeId: string,
): Promise<string> {
  const response = await classroomConfirmRequestPOST(
    internalRequest({ codeId, userId }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    data: { requestId: string };
  };
  return body.data.requestId;
}

describe("课堂代码删除确认链路(tests/endpoint/classroom-delete-confirm)", () => {
  it("创建段:内网端点建确认请求 → 回执卡片载荷含代码名,Redis 裸读为 pending(S-5 发起段)", async () => {
    const userId = await makeUser("create");
    const codeId = await createCode(userId, "待删代码");

    const response = await classroomConfirmRequestPOST(
      internalRequest({ codeId, userId }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { requestId: string; codeId: string; codeName: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({ codeId, codeName: "待删代码" });
    expect(body.data.requestId).not.toBe("");

    // 缓存真值:裸读 Redis(期望值独立于被测层)
    expect(
      await redis.get(`confirm-delete:${userId}:${body.data.requestId}`),
    ).toBe("pending");
  });

  it("创建段守卫:缺/错 service-token → 401(服务级令牌守卫)", async () => {
    const userId = await makeUser("guard");
    const codeId = await createCode(userId, "守卫目标");

    const noToken = await classroomConfirmRequestPOST(
      internalRequest({ codeId, userId }, ""),
    );
    expect(noToken.status).toBe(401);

    const badToken = await classroomConfirmRequestPOST(
      internalRequest({ codeId, userId }, "wrong-token"),
    );
    expect(badToken.status).toBe(401);
  });

  it("创建段越权:乙以自己 userId 请求甲的代码 → 404 NOT_FOUND,甲代码未动(E-1,BR-1)", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("cfm-a"),
      makeUser("cfm-b"),
    ]);
    const codeId = await createCode(userA, "甲的代码");

    const response = await classroomConfirmRequestPOST(
      internalRequest({ codeId, userId: userB }),
    );
    expect(response.status).toBe(404);

    const rows = await codeRowsOf(userA);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "甲的代码" });
  });

  it("缺确认请求 id:DELETE 不带 query → 400 INVALID_INPUT(E-7 入口即拒,INV-C)", async () => {
    const userId = await makeUser("noparam");
    const codeId = await createCode(userId, "无参目标");
    signIn(userId);

    const response = await deleteCodeDELETE(deleteCodeRequest(codeId), {
      params: Promise.resolve({ codeId }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false });
    expect(await codeRowsOf(userId)).toHaveLength(1);
  });

  it("全链:创建 → 用户标记确认 → 携 id 删除成功,代码行与运行记录级联消失且指针清空(D-15)", async () => {
    const userId = await makeUser("full");
    const codeId = await createCode(userId, "全链代码");
    await insertRunRecord(codeId);
    await insertLastOpened(userId, codeId);

    const requestId = await createConfirmRequest(userId, codeId);

    signIn(userId);
    const markResponse = await confirmDeletePOST(
      markConfirmedRequest(requestId),
    );
    expect(markResponse.status).toBe(200);
    expect(await redis.get(`confirm-delete:${userId}:${requestId}`)).toBe(
      "confirmed",
    );

    const deleteResponse = await deleteCodeDELETE(
      deleteCodeRequest(codeId, requestId),
      {
        params: Promise.resolve({ codeId }),
      },
    );
    expect(deleteResponse.status).toBe(200);

    // 三断言:代码消失;运行记录级联消失;指针清空(restrict FK 由用例事务承载)
    expect(await codeRowsOf(userId)).toHaveLength(0);
    const runs = await db
      .select()
      .from(classroomRunRecord)
      .where(eq(classroomRunRecord.codeId, codeId));
    expect(runs).toHaveLength(0);
    const [stateRow] = await db
      .select()
      .from(classroomState)
      .where(eq(classroomState.userId, userId));
    expect(stateRow?.lastOpenedCodeId ?? null).toBeNull();
  });

  it("未经确认不删除(BR-5):pending 状态携 id 删除 → 409,代码与运行记录原数据未动(E-7)", async () => {
    const userId = await makeUser("unconfirmed");
    const codeId = await createCode(userId, "未确认代码");
    await insertRunRecord(codeId);

    const requestId = await createConfirmRequest(userId, codeId);

    signIn(userId);
    const deleteResponse = await deleteCodeDELETE(
      deleteCodeRequest(codeId, requestId),
      {
        params: Promise.resolve({ codeId }),
      },
    );
    expect(deleteResponse.status).toBe(409);
    expect(await deleteResponse.json()).toMatchObject({
      ok: false,
      error: "AI_CLASSROOM_CONFIRM_REQUIRED",
    });

    // 越权直证回读:拒绝之外,原数据未动
    const rows = await codeRowsOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "未确认代码" });
    const runs = await db
      .select()
      .from(classroomRunRecord)
      .where(eq(classroomRunRecord.codeId, codeId));
    expect(runs).toHaveLength(1);
  });

  it("标记缺失即失效(BR-6):未知 requestId 删除 → 404,原数据未动(E-6)", async () => {
    const userId = await makeUser("missing");
    const codeId = await createCode(userId, "失效代码");
    signIn(userId);

    const deleteResponse = await deleteCodeDELETE(
      deleteCodeRequest(codeId, `req-${crypto.randomUUID()}`),
      { params: Promise.resolve({ codeId }) },
    );
    expect(deleteResponse.status).toBe(404);
    expect(await deleteResponse.json()).toMatchObject({
      ok: false,
      error: "AI_CLASSROOM_CONFIRM_MISSING",
    });
    expect(await codeRowsOf(userId)).toHaveLength(1);
  });

  it("确认标记越权:乙标记甲会话的 requestId → 404(键隔离),标记值不变", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("mark-a"),
      makeUser("mark-b"),
    ]);
    const codeId = await createCode(userA, "甲的待删代码");

    const requestId = await createConfirmRequest(userA, codeId);

    signIn(userB);
    const markResponse = await confirmDeletePOST(
      markConfirmedRequest(requestId),
    );
    expect(markResponse.status).toBe(404);
    expect(await redis.get(`confirm-delete:${userA}:${requestId}`)).toBe(
      "pending",
    );
  });

  it("GET 读端点既有行为零变化(回归锚):读指定份返回按份视图", async () => {
    const userId = await makeUser("regress");
    const codeId = await createCode(userId, "回归锚");
    signIn(userId);

    const response = await getCodeGET(
      new Request(`http://localhost${apiClassroomCode(codeId)}`),
      { params: Promise.resolve({ codeId }) },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { id: string; name: string; content: string | null };
    };
    expect(body.data).toMatchObject({ id: codeId, name: "回归锚" });
  });
});
