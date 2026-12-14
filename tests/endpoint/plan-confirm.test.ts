/**
 * /api/internal/plan/confirm-requests 与 DELETE /api/plans/{id} 携确认 id
 * 端点接口测试:直接调用 route handler(Request → Response),真实
 * Postgres + Redis(compose.dev.yaml)。getCurrentSession 桩接(逐例重置);
 * 断言以 HTTP 状态码 + body 判别;落库以裸读 plan/calendarEntry 表、缓存
 * 以裸读 Redis 为期望来源(禁由被测层推导);越权直证带库内回读
 * (拒绝之外,原数据未动);删除计划不清日程(BR-10)双断言。
 * 形态对齐 calendar-confirm.test.ts(AXY-35)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { POST as planConfirmRequestPOST } from "@/app/api/internal/plan/confirm-requests/route";
import { DELETE as deletePlanDELETE } from "@/app/api/plans/[id]/route";
import { POST as createPlanPOST } from "@/app/api/plans/route";
import { POST as confirmDeletePOST } from "@/app/api/calendar/confirm-delete/route";
import { POST as createEntryPOST } from "@/app/api/calendar/entries/route";
import { API_ROUTES, apiPlan } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { redis } from "@/config/redis";
import { calendarEntry, plan, user } from "@/db/schema";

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
    user: { id: userId, name: "plan", username: "plan", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `plan-cfm-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `计划确认接口-${tag}`,
    email: `${id}@plan.cfm.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

function planRowsOf(userId: string) {
  return db.select().from(plan).where(eq(plan.userId, userId));
}

function entryRowsOf(userId: string) {
  return db
    .select()
    .from(calendarEntry)
    .where(eq(calendarEntry.userId, userId));
}

async function createPlan(userId: string, name: string): Promise<string> {
  signIn(userId);
  const response = await createPlanPOST(
    new Request(`http://localhost${API_ROUTES.plans}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    }),
  );
  expect(response.status).toBe(200);
  const [row] = await planRowsOf(userId);
  return row!.id;
}

/** 经页面同款端点在计划内新建日程(带归属),供删除计划清归属断言。 */
async function createEntryInPlan(
  userId: string,
  planId: string,
  title: string,
): Promise<string> {
  signIn(userId);
  const response = await createEntryPOST(
    new Request(`http://localhost${API_ROUTES.calendarEntries}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: "2026-12-16",
        title,
        content: null,
        startTime: null,
        endTime: null,
        planId,
      }),
    }),
  );
  expect(response.status).toBe(200);
  const rows = await entryRowsOf(userId);
  const [row] = rows.filter((r) => r.title === title);
  return row!.id;
}

function internalRequest(body: unknown): Request {
  return new Request(
    `http://localhost${API_ROUTES.internalPlanConfirmRequests}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-service-token": TOKEN,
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

function deletePlanRequest(planId: string, requestId: string): Request {
  const url = new URL(`${ORIGIN}${apiPlan(planId)}`);
  url.searchParams.set("confirmRequestId", requestId);
  return new Request(url, { method: "DELETE" });
}

async function createConfirmRequest(
  userId: string,
  planId: string,
): Promise<string> {
  const response = await planConfirmRequestPOST(
    internalRequest({ planId, userId }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as {
    data: { requestId: string };
  };
  return body.data.requestId;
}

describe("AI 计划删除确认链路(tests/endpoint/plan/confirm)", () => {
  it("创建段:内网端点建确认请求 → 回执卡片载荷含计划名,Redis 裸读为 pending", async () => {
    const userId = await makeUser("create");
    const planId = await createPlan(userId, "待删计划");

    const response = await planConfirmRequestPOST(
      internalRequest({ planId, userId }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { requestId: string; planId: string; planName: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({ planId, planName: "待删计划" });
    expect(body.data.requestId).not.toBe("");

    // 缓存真值:裸读 Redis(期望值独立于被测层)
    expect(
      await redis.get(`confirm-delete:${userId}:${body.data.requestId}`),
    ).toBe("pending");
  });

  it("创建段越权:乙以自己 userId 请求甲的计划 → 404 NOT_FOUND,甲计划未动", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("cfm-a"),
      makeUser("cfm-b"),
    ]);
    const planId = await createPlan(userA, "甲的计划");

    const response = await planConfirmRequestPOST(
      internalRequest({ planId, userId: userB }),
    );
    expect(response.status).toBe(404);

    const rows = await planRowsOf(userA);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: "甲的计划" });
  });

  it("全链:创建 → 用户标记确认 → 携 id 删除成功,计划行消失且日程保留回无计划态(BR-10)", async () => {
    const userId = await makeUser("full");
    const planId = await createPlan(userId, "全链计划");
    const entryId = await createEntryInPlan(userId, planId, "全链条目");

    const requestId = await createConfirmRequest(userId, planId);

    signIn(userId);
    const markResponse = await confirmDeletePOST(
      markConfirmedRequest(requestId),
    );
    expect(markResponse.status).toBe(200);
    expect(await redis.get(`confirm-delete:${userId}:${requestId}`)).toBe(
      "confirmed",
    );

    const deleteResponse = await deletePlanDELETE(
      deletePlanRequest(planId, requestId),
      {
        params: Promise.resolve({ id: planId }),
      },
    );
    expect(deleteResponse.status).toBe(200);

    // 双断言:计划消失;日程仍存且归属清空
    expect(await planRowsOf(userId)).toHaveLength(0);
    const entries = await entryRowsOf(userId);
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ id: entryId, planId: null });
  });

  it("未经确认不删除(BR-5):pending 状态携 id 删除 → 409,计划与日程原数据未动", async () => {
    const userId = await makeUser("unconfirmed");
    const planId = await createPlan(userId, "未确认计划");
    await createEntryInPlan(userId, planId, "未确认条目");

    const requestId = await createConfirmRequest(userId, planId);

    signIn(userId);
    const deleteResponse = await deletePlanDELETE(
      deletePlanRequest(planId, requestId),
      {
        params: Promise.resolve({ id: planId }),
      },
    );
    expect(deleteResponse.status).toBe(409);
    expect(await deleteResponse.json()).toMatchObject({
      ok: false,
      error: "AI_PLAN_CONFIRM_REQUIRED",
    });

    // 越权直证回读:拒绝之外,原数据未动
    const plans = await planRowsOf(userId);
    expect(plans).toHaveLength(1);
    expect(plans[0]).toMatchObject({ name: "未确认计划" });
    const entries = await entryRowsOf(userId);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.planId).toBe(planId);
  });

  it("标记缺失即失效(BR-6):未知 requestId 删除 → 404,原数据未动", async () => {
    const userId = await makeUser("missing");
    const planId = await createPlan(userId, "失效计划");
    signIn(userId);

    const deleteResponse = await deletePlanDELETE(
      deletePlanRequest(planId, `req-${crypto.randomUUID()}`),
      { params: Promise.resolve({ id: planId }) },
    );
    expect(deleteResponse.status).toBe(404);
    expect(await deleteResponse.json()).toMatchObject({
      ok: false,
      error: "AI_PLAN_CONFIRM_MISSING",
    });
    expect(await planRowsOf(userId)).toHaveLength(1);
  });

  it("确认标记越权:乙标记甲会话的 requestId → 404(键隔离),标记值不变", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("mark-a"),
      makeUser("mark-b"),
    ]);
    const planId = await createPlan(userA, "甲的待删计划");

    const requestId = await createConfirmRequest(userA, planId);

    signIn(userB);
    const markResponse = await confirmDeletePOST(
      markConfirmedRequest(requestId),
    );
    expect(markResponse.status).toBe(404);
    expect(await redis.get(`confirm-delete:${userA}:${requestId}`)).toBe(
      "pending",
    );
  });
});
