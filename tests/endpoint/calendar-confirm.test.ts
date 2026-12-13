/**
 * /api/calendar/confirm-delete 与 /api/internal/calendar/confirm-requests
 * 端点接口测试:直接调用 route handler(Request → Response),真实
 * Postgres + Redis(compose.dev.yaml)。getCurrentSession 桩接(逐例重置);
 * 断言以 HTTP 状态码 + body 判别;落库以裸读 calendarEntry 表、缓存以
 * 裸读 Redis 为期望来源(禁由被测层推导);越权直证带库内回读
 * (拒绝之外,原数据未动)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { POST as confirmDeletePOST } from "@/app/api/calendar/confirm-delete/route";
import { POST as confirmRequestPOST } from "@/app/api/internal/calendar/confirm-requests/route";
import { DELETE } from "@/app/api/calendar/entries/[id]/route";
import { POST as createEntryPOST } from "@/app/api/calendar/entries/route";
import { API_ROUTES, apiCalendarEntry } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { redis } from "@/config/redis";
import { calendarEntry, user } from "@/db/schema";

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
    user: { id: userId, name: "cal", username: "cal", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `cal-cfm-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `确认接口-${tag}`,
    email: `${id}@cal.cfm.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

function entryRowsOf(userId: string) {
  return db
    .select()
    .from(calendarEntry)
    .where(eq(calendarEntry.userId, userId));
}

async function createEntry(userId: string, title: string): Promise<string> {
  signIn(userId);
  const response = await createEntryPOST(
    new Request(`http://localhost${API_ROUTES.calendarEntries}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: "2026-11-18",
        title,
        content: null,
        startTime: null,
        endTime: null,
      }),
    }),
  );
  expect(response.status).toBe(200);
  const [row] = await entryRowsOf(userId);
  return row!.id;
}

function internalRequest(body: unknown): Request {
  return new Request(
    `http://localhost${API_ROUTES.internalCalendarConfirmRequests}`,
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

function confirmDeleteRequest(requestId: string): Request {
  return new Request(`http://localhost${API_ROUTES.calendarConfirmDelete}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId }),
  });
}

function deleteEntryRequest(entryId: string, requestId: string): Request {
  const url = new URL(`${ORIGIN}${apiCalendarEntry(entryId)}`);
  url.searchParams.set("confirmRequestId", requestId);
  return new Request(url, { method: "DELETE" });
}

describe("AI 删除确认链路(tests/endpoint/calendar/confirm)", () => {
  it("创建段:内网端点建确认请求 → 回执卡片载荷,Redis 裸读为 pending", async () => {
    const userId = await makeUser("create");
    const entryId = await createEntry(userId, "待删条目");

    const response = await confirmRequestPOST(
      internalRequest({ entryId, userId }),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { requestId: string; entryId: string; title: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({ entryId, title: "待删条目" });
    expect(body.data.requestId).not.toBe("");

    // 缓存真值:裸读 Redis(期望值独立于被测层)
    expect(
      await redis.get(`confirm-delete:${userId}:${body.data.requestId}`),
    ).toBe("pending");
  });

  it("创建段越权:乙以自己 userId 请求甲的条目 → 404 NOT_FOUND,甲条目未动", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("cfm-a"),
      makeUser("cfm-b"),
    ]);
    const entryId = await createEntry(userA, "甲的条目");

    const response = await confirmRequestPOST(
      internalRequest({ entryId, userId: userB }),
    );
    expect(response.status).toBe(404);

    const rows = await entryRowsOf(userA);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: "甲的条目" });
  });

  it("全链:创建 → 用户标记确认 → 携 id 删除成功,库内行消失", async () => {
    const userId = await makeUser("full");
    const entryId = await createEntry(userId, "全链条目");

    const createResponse = await confirmRequestPOST(
      internalRequest({ entryId, userId }),
    );
    const { requestId } = (
      (await createResponse.json()) as {
        data: { requestId: string };
      }
    ).data;

    signIn(userId);
    const markResponse = await confirmDeletePOST(
      confirmDeleteRequest(requestId),
    );
    expect(markResponse.status).toBe(200);
    expect(await redis.get(`confirm-delete:${userId}:${requestId}`)).toBe(
      "confirmed",
    );

    const deleteResponse = await DELETE(
      deleteEntryRequest(entryId, requestId),
      {
        params: Promise.resolve({ id: entryId }),
      },
    );
    expect(deleteResponse.status).toBe(200);
    expect(await entryRowsOf(userId)).toHaveLength(0);
  });

  it("未经确认不删除(BR-3):pending 状态携 id 删除 → 409,原数据未动", async () => {
    const userId = await makeUser("unconfirmed");
    const entryId = await createEntry(userId, "未确认条目");

    const createResponse = await confirmRequestPOST(
      internalRequest({ entryId, userId }),
    );
    const { requestId } = (
      (await createResponse.json()) as {
        data: { requestId: string };
      }
    ).data;

    signIn(userId);
    const deleteResponse = await DELETE(
      deleteEntryRequest(entryId, requestId),
      {
        params: Promise.resolve({ id: entryId }),
      },
    );
    expect(deleteResponse.status).toBe(409);
    expect(await deleteResponse.json()).toMatchObject({
      ok: false,
      error: "AI_CALENDAR_CONFIRM_REQUIRED",
    });

    // 越权直证回读:拒绝之外,原数据未动
    const rows = await entryRowsOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: "未确认条目" });
  });

  it("标记缺失即失效(BR-4):未知 requestId 删除 → 404,原数据未动", async () => {
    const userId = await makeUser("missing");
    const entryId = await createEntry(userId, "失效条目");
    signIn(userId);

    const deleteResponse = await DELETE(
      deleteEntryRequest(entryId, `req-${crypto.randomUUID()}`),
      { params: Promise.resolve({ id: entryId }) },
    );
    expect(deleteResponse.status).toBe(404);
    expect(await deleteResponse.json()).toMatchObject({
      ok: false,
      error: "AI_CALENDAR_CONFIRM_MISSING",
    });
    expect(await entryRowsOf(userId)).toHaveLength(1);
  });

  it("确认标记越权:乙标记甲会话的 requestId → 404(键隔离),标记值不变", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("mark-a"),
      makeUser("mark-b"),
    ]);
    const entryId = await createEntry(userA, "甲的待删条目");

    const createResponse = await confirmRequestPOST(
      internalRequest({ entryId, userId: userA }),
    );
    const { requestId } = (
      (await createResponse.json()) as {
        data: { requestId: string };
      }
    ).data;

    signIn(userB);
    const markResponse = await confirmDeletePOST(
      confirmDeleteRequest(requestId),
    );
    expect(markResponse.status).toBe(404);
    expect(await redis.get(`confirm-delete:${userA}:${requestId}`)).toBe(
      "pending",
    );
  });
});
