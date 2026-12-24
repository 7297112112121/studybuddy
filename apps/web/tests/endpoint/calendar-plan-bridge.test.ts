/**
 * 日历-计划桥接端点接口测试:直接调用日历条目 route handler,真实
 * Postgres;会话桩逐例重置。覆盖 C-9 读扩展(scope=unplanned 收纳候选)、
 * C-10 写收口(POST 携 planId+orderValue 落库、PUT 剥除 planId 仅承载
 * 序值)与 scope 查询的归属过滤。桥接接线未落地,预期全红。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET, POST } from "@/app/api/calendar/entries/route";
import { PUT as UPDATE_ENTRY } from "@/app/api/calendar/entries/[id]/route";
import { API_ROUTES, apiCalendarEntry } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { calendarEntry, plan, user } from "@/db/schema";

const ORIGIN = "http://localhost";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "bridge", username: "bridge", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `bridge-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `桥接接口-${tag}`,
    email: `${id}@bridge.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

async function makePlan(userId: string, name = "桥接计划"): Promise<string> {
  const [row] = await db.insert(plan).values({ userId, name }).returning();
  return row.id;
}

async function makeEntry(
  userId: string,
  date: string,
  title: string,
  planId: string | null = null,
  orderValue: number | null = null,
): Promise<string> {
  const [row] = await db
    .insert(calendarEntry)
    .values({
      userId,
      entryDate: date,
      title,
      startTime: null,
      endTime: null,
      planId,
      orderValue,
    })
    .returning();
  return row.id;
}

describe("GET /api/calendar/entries?scope=unplanned(C-9,S-07 收纳候选)", () => {
  it("仅返回本人无计划日程,已入计划的成员不出现", async () => {
    const userId = await makeUser("read");
    const planId = await makePlan(userId);
    await makeEntry(userId, "2026-12-14", "候选甲");
    await makeEntry(userId, "2026-12-15", "候选乙");
    await makeEntry(userId, "2026-12-16", "已入计划", planId, 1);
    signIn(userId);
    const res = await GET(
      new Request(`${ORIGIN}${API_ROUTES.calendarEntries}?scope=unplanned`),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data?: { title: string }[];
    };
    expect(body.ok).toBe(true);
    expect(body.data?.map((e) => e.title).sort()).toEqual(["候选乙", "候选甲"]);
  });

  it("仅限本人:他人无计划日程不进入候选(越权读直证)", async () => {
    const owner = await makeUser("read-owner");
    const reader = await makeUser("read-other");
    await makeEntry(owner, "2026-12-14", "他人候选");
    signIn(reader);
    const res = await GET(
      new Request(`${ORIGIN}${API_ROUTES.calendarEntries}?scope=unplanned`),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data?: { title: string }[];
    };
    expect(body.data ?? []).toEqual([]);
  });
});

describe("POST /api/calendar/entries 携 planId(C-10,S-04 计划内新建)", () => {
  it("planId+orderValue 落库,归属即时建立(裸读落库真值)", async () => {
    const userId = await makeUser("create");
    const planId = await makePlan(userId);
    signIn(userId);
    const res = await POST(
      new Request(`${ORIGIN}${API_ROUTES.calendarEntries}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: "2026-12-16",
          title: "计划内新建",
          content: null,
          startTime: null,
          endTime: null,
          planId,
          orderValue: 2,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0].planId).toBe(planId);
    expect(rows[0].orderValue).toBe(2);
  });
});

describe("PUT /api/calendar/entries/{id}(C-10 收口,planId 剥除)", () => {
  it("仅承载自身字段与序值:orderValue 更新落库", async () => {
    const userId = await makeUser("put");
    const planId = await makePlan(userId);
    const entryId = await makeEntry(userId, "2026-12-14", "成员", planId, 1);
    signIn(userId);
    const res = await UPDATE_ENTRY(
      new Request(apiCalendarEntryPath(entryId), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: "2026-12-14",
          title: "改名",
          content: null,
          startTime: null,
          endTime: null,
          orderValue: 3,
        }),
      }),
      { params: Promise.resolve({ id: entryId }) },
    );
    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].title).toBe("改名");
    expect(rows[0].orderValue).toBe(3);
  });

  it("携带 planId 换绑被契约剥除,归属保持原计划不变(C-10/BR-2)", async () => {
    const userId = await makeUser("put-rebind");
    const planId = await makePlan(userId);
    const otherPlanId = await makePlan(userId, "另一计划");
    const entryId = await makeEntry(userId, "2026-12-14", "成员", planId, 1);
    signIn(userId);
    const res = await UPDATE_ENTRY(
      new Request(apiCalendarEntryPath(entryId), {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: "2026-12-14",
          title: "改名",
          content: null,
          startTime: null,
          endTime: null,
          orderValue: 1,
          planId: otherPlanId,
        }),
      }),
      { params: Promise.resolve({ id: entryId }) },
    );
    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].planId).toBe(planId);
    expect(rows[0].planId).not.toBe(otherPlanId);
  });
});

/** 条目动态端点路径(经端点词汇构造)。 */
function apiCalendarEntryPath(entryId: string): string {
  return `${ORIGIN}${apiCalendarEntry(entryId)}`;
}
