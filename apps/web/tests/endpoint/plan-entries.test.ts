/**
 * /api/plans/{id}/entries 端点接口测试:直接调用 route handler,真实
 * Postgres;会话桩逐例重置。覆盖线性视图读(S-15,含排序定型与派生区间)、
 * 收纳(S-06/S-07/BR-2 拒绝换绑/D-10 自动定序)、移出(S-08/BR-7)与
 * 越权直证(BR-3,带库内回读)。route 模块未落地,预期全红。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { DELETE as REMOVE_ENTRY } from "@/app/api/plans/[id]/entries/[entryId]/route";
import { GET, POST } from "@/app/api/plans/[id]/entries/route";
import { apiPlanEntries, apiPlanEntry } from "@/config/routes";
import { planEntriesViewSchema } from "@/feature/plan/validation";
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
    user: { id: userId, name: "plan-ent", username: "plan-ent", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `plan-ent-ep-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `计划成员接口-${tag}`,
    email: `${id}@plan.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

async function makePlan(userId: string, name = "高数一轮"): Promise<string> {
  const [row] = await db.insert(plan).values({ userId, name }).returning();
  return row.id;
}

/** 直插条目造号(前置造号不是断言目标)。 */
async function makeEntry(
  userId: string,
  date: string,
  title: string,
  times: { start: string; end: string } | null,
  planId: string | null = null,
  orderValue: number | null = null,
): Promise<string> {
  const [row] = await db
    .insert(calendarEntry)
    .values({
      userId,
      entryDate: date,
      title,
      startTime: times?.start ?? null,
      endTime: times?.end ?? null,
      planId,
      orderValue,
    })
    .returning();
  return row.id;
}

function entriesUrl(planId: string): string {
  return `${ORIGIN}${apiPlanEntries(planId)}`;
}

function entryUrl(planId: string, entryId: string): string {
  return `${ORIGIN}${apiPlanEntry(planId, entryId)}`;
}

describe("GET /api/plans/{id}/entries:线性视图读(S-15)", () => {
  it("载荷经响应契约复验:计划头含派生区间,成员按 BR-6/8 排序定型返回", async () => {
    const userId = await makeUser("read");
    const planId = await makePlan(userId);
    const noTime = await makeEntry(
      userId,
      "2026-12-10",
      "无时间",
      null,
      planId,
      2,
    );
    const timed = await makeEntry(
      userId,
      "2026-12-20",
      "有时间",
      { start: "2026-12-20 08:00:00", end: "2026-12-20 09:00:00" },
      planId,
    );
    signIn(userId);
    const res = await GET(new Request(entriesUrl(planId)), {
      params: Promise.resolve({ id: planId }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; data?: unknown };
    expect(body.ok).toBe(true);
    const parsed = planEntriesViewSchema.safeParse(body.data);
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(parsed.data.plan.range).toEqual({
      start: "2026-12-10",
      end: "2026-12-20",
    });
    expect(parsed.data.entries.map((e) => e.id)).toEqual([timed, noTime]);
  });

  it("计划不存在或非本人 → 归一 NOT_FOUND(BR-3)", async () => {
    const attacker = await makeUser("read-attacker");
    const owner = await makeUser("read-owner");
    const planId = await makePlan(owner);
    signIn(attacker);
    const res = await GET(new Request(entriesUrl(planId)), {
      params: Promise.resolve({ id: planId }),
    });
    expect(res.status).toBe(404);
  });
});

describe("POST /api/plans/{id}/entries:收纳(S-06/S-07/BR-2/D-10)", () => {
  it("收纳无计划日程 → 归属建立,日程自身字段零变化(裸读逐字段)", async () => {
    const userId = await makeUser("collect");
    const planId = await makePlan(userId);
    const entryId = await makeEntry(userId, "2026-12-14", "待收纳", {
      start: "2026-12-14 09:30:00",
      end: "2026-12-14 10:30:00",
    });
    signIn(userId);
    const res = await POST(
      new Request(entriesUrl(planId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId }),
      }),
      { params: Promise.resolve({ id: planId }) },
    );
    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].planId).toBe(planId);
    expect(rows[0].title).toBe("待收纳");
    expect(rows[0].entryDate).toBe("2026-12-14");
    expect(rows[0].startTime).toBe("2026-12-14 09:30:00");
    expect(rows[0].endTime).toBe("2026-12-14 10:30:00");
  });

  it("收纳无时间日程 → orderValue 自动分配区段最大 + 1(D-10)", async () => {
    const userId = await makeUser("collect-order");
    const planId = await makePlan(userId);
    await makeEntry(userId, "2026-12-14", "占位", null, planId, 4);
    const target = await makeEntry(userId, "2026-12-15", "无时间", null);
    signIn(userId);
    const res = await POST(
      new Request(entriesUrl(planId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId: target }),
      }),
      { params: Promise.resolve({ id: planId }) },
    );
    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, target));
    expect(rows[0].orderValue).toBe(5);
  });

  it("收纳已入他计划日程 → 拒绝(不可区分拒绝),库内归属未动(BR-2)", async () => {
    const userId = await makeUser("collect-bound");
    const planId = await makePlan(userId);
    const otherPlanId = await makePlan(userId, "另一计划");
    const entryId = await makeEntry(
      userId,
      "2026-12-14",
      "已有归属",
      null,
      otherPlanId,
      1,
    );
    signIn(userId);
    const res = await POST(
      new Request(entriesUrl(planId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId }),
      }),
      { params: Promise.resolve({ id: planId }) },
    );
    expect(res.status).toBe(400);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].planId).toBe(otherPlanId);
  });

  it("收纳他人日程 → 归一 NOT_FOUND,库内未动(越权直证带库内回读)", async () => {
    const owner = await makeUser("collect-owner");
    const attacker = await makeUser("collect-attacker");
    const planId = await makePlan(attacker);
    const entryId = await makeEntry(owner, "2026-12-14", "他人日程", null);
    signIn(attacker);
    const res = await POST(
      new Request(entriesUrl(planId), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId }),
      }),
      { params: Promise.resolve({ id: planId }) },
    );
    expect(res.status).toBe(404);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].planId).toBeNull();
  });
});

describe("DELETE /api/plans/{id}/entries/{entryId}:移出(S-08/BR-7)", () => {
  it("属主移出 → 归属与序值置空,日程条目保留", async () => {
    const userId = await makeUser("remove");
    const planId = await makePlan(userId);
    const entryId = await makeEntry(
      userId,
      "2026-12-14",
      "成员日程",
      null,
      planId,
      1,
    );
    signIn(userId);
    const res = await REMOVE_ENTRY(
      new Request(entryUrl(planId, entryId), { method: "DELETE" }),
      {
        params: Promise.resolve({ id: planId, entryId }),
      },
    );
    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].planId).toBeNull();
    expect(rows[0].orderValue).toBeNull();
    expect(rows[0].title).toBe("成员日程");
  });

  it("非属主移出 → 归一 NOT_FOUND,归属原样(越权直证带库内回读)", async () => {
    const owner = await makeUser("remove-owner");
    const attacker = await makeUser("remove-attacker");
    const planId = await makePlan(owner);
    const entryId = await makeEntry(
      owner,
      "2026-12-14",
      "他人成员",
      null,
      planId,
      1,
    );
    signIn(attacker);
    const res = await REMOVE_ENTRY(
      new Request(entryUrl(planId, entryId), { method: "DELETE" }),
      {
        params: Promise.resolve({ id: planId, entryId }),
      },
    );
    expect(res.status).toBe(404);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows[0].planId).toBe(planId);
  });
});
