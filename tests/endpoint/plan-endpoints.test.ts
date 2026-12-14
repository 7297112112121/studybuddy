/**
 * /api/plans 端点接口测试:直接调用 route handler(Request → Response),
 * 真实 Postgres;getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例
 * 重置)。断言以 HTTP 状态码 + body 判别;落库/读回以裸读 plan/
 * calendarEntry 表为期望来源(禁由被测层推导);越权直证带库内回读。
 * route 模块未落地,预期全红。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { DELETE, PUT } from "@/app/api/plans/[id]/route";
import { GET, POST } from "@/app/api/plans/route";
import { API_ROUTES, apiPlan } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { calendarEntry, plan, user } from "@/db/schema";

const BASE = `http://localhost${API_ROUTES.plans}`;
const ORIGIN = "http://localhost";

afterAll(async () => {
  await db.$client.end();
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
  const id = `plan-ep-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `计划接口-${tag}`,
    email: `${id}@plan.ep.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 裸读 plan 作期望来源。 */
function plansOf(userId: string) {
  return db.select().from(plan).where(eq(plan.userId, userId));
}

function postJson(body: unknown): Promise<Response> {
  return POST(
    new Request(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function planUrl(id: string): string {
  return `${ORIGIN}${apiPlan(id)}`;
}

function putJson(id: string, body: unknown): Promise<Response> {
  return PUT(
    new Request(planUrl(id), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

function deleteJson(id: string): Promise<Response> {
  return DELETE(new Request(planUrl(id), { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });
}

describe("POST /api/plans:创建(S-01/S-02)", () => {
  it("合法名称 → 创建成功,载荷为计划视图,裸读落库一致", async () => {
    const userId = await makeUser("create");
    signIn(userId);
    const res = await postJson({ name: "高数一轮" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data?: { id: string; name: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data?.name).toBe("高数一轮");
    const rows = await plansOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("高数一轮");
  });

  it.each([
    ["空名称", ""],
    ["51 字超限", "字".repeat(51)],
  ])("非法名称(%s) → 拒绝,无落库", async (_name, value) => {
    const userId = await makeUser("invalid");
    signIn(userId);
    const res = await postJson({ name: value });
    expect(res.status).toBe(400);
    const rows = await plansOf(userId);
    expect(rows).toHaveLength(0);
  });
});

describe("GET /api/plans:名下计划列表(S-01)", () => {
  it("仅返回本人计划(他人计划不可见)", async () => {
    const me = await makeUser("list-me");
    const other = await makeUser("list-other");
    await db.insert(plan).values({ userId: me, name: "我的计划" });
    await db.insert(plan).values({ userId: other, name: "他人计划" });
    signIn(me);
    const res = await GET(new Request(BASE));
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      data?: { name: string }[];
    };
    expect(body.data?.map((p) => p.name)).toEqual(["我的计划"]);
  });
});

describe("PUT /api/plans/{id}:重命名(S-03/BR-3)", () => {
  it("属主重命名 → 成功且裸读更新", async () => {
    const userId = await makeUser("rename");
    const [row] = await db
      .insert(plan)
      .values({ userId, name: "旧名" })
      .returning();
    signIn(userId);
    const res = await putJson(row.id, { name: "新名" });
    expect(res.status).toBe(200);
    const rows = await plansOf(userId);
    expect(rows[0].name).toBe("新名");
  });

  it("非属主重命名 → 归一 NOT_FOUND,库内原数据未动(越权直证带库内回读)", async () => {
    const owner = await makeUser("rename-owner");
    const attacker = await makeUser("rename-attacker");
    const [row] = await db
      .insert(plan)
      .values({ userId: owner, name: "原名" })
      .returning();
    signIn(attacker);
    const res = await putJson(row.id, { name: "篡改" });
    expect(res.status).toBe(404);
    const rows = await plansOf(owner);
    expect(rows[0].name).toBe("原名");
  });
});

describe("DELETE /api/plans/{id}:删除与日程保护(S-09/BR-7)", () => {
  it("属主删除 → 计划消失,成员日程保留且归属置空(回无计划态)", async () => {
    const userId = await makeUser("delete");
    const [row] = await db
      .insert(plan)
      .values({ userId, name: "待删计划" })
      .returning();
    await db.insert(calendarEntry).values({
      userId,
      entryDate: "2026-12-14",
      title: "成员日程",
      planId: row.id,
      orderValue: 1,
    });
    signIn(userId);
    const res = await deleteJson(row.id);
    expect(res.status).toBe(200);
    expect(await plansOf(userId)).toHaveLength(0);
    const entries = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.userId, userId));
    expect(entries).toHaveLength(1);
    expect(entries[0].title).toBe("成员日程");
    expect(entries[0].planId).toBeNull();
  });

  it("非属主删除 → 归一 NOT_FOUND,计划与成员归属原样(越权直证带库内回读)", async () => {
    const owner = await makeUser("delete-owner");
    const attacker = await makeUser("delete-attacker");
    const [row] = await db
      .insert(plan)
      .values({ userId: owner, name: "他人计划" })
      .returning();
    signIn(attacker);
    const res = await deleteJson(row.id);
    expect(res.status).toBe(404);
    const rows = await plansOf(owner);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe("他人计划");
  });
});
