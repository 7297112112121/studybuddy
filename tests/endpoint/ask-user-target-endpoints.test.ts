/**
 * 删除目标只读端点与无 query 删除端点接口测试(AXY-67 T-11/T-14,
 * 真实 Postgres):GET 单资源返回本人视图、越权/不存在归一 404;DELETE
 * 不再要求 confirmRequestId(旧确认链路下线)。getCurrentSession 桩接。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET as getCalendarEntryRoute } from "@/app/api/calendar/entries/[id]/route";
import { DELETE as deleteCalendarEntryRoute } from "@/app/api/calendar/entries/[id]/route";
import { POST as createCalendarEntryRoute } from "@/app/api/calendar/entries/route";
import { GET as getPlanRoute } from "@/app/api/plans/[id]/route";
import { DELETE as deletePlanRoute } from "@/app/api/plans/[id]/route";
import { POST as createPlanRoute } from "@/app/api/plans/route";
import { GET as getClassroomCodeRoute } from "@/app/api/classroom/codes/[codeId]/route";
import { DELETE as deleteClassroomCodeRoute } from "@/app/api/classroom/codes/[codeId]/route";
import { POST as createClassroomCodeRoute } from "@/app/api/classroom/codes/route";
import { API_ROUTES } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { calendarEntry, classroomCode, plan, user } from "@/db/schema";

const ORIGIN = "http://localhost";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "target", username: "target", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `ask-target-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `删除目标-${tag}`,
    email: `${id}@ask.target.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

function params(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

function paramsCode(codeId: string): {
  params: Promise<{ codeId: string }>;
} {
  return { params: Promise.resolve({ codeId }) };
}

function postJson(url: string, body: unknown): Request {
  return new Request(`${ORIGIN}${url}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function createCalendarEntry(userId: string, title: string) {
  signIn(userId);
  const response = await createCalendarEntryRoute(
    postJson(API_ROUTES.calendarEntries, {
      date: "2026-12-20",
      title,
      content: null,
      startTime: null,
      endTime: null,
    }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as { data: { id: string } };
  return body.data.id;
}

async function createPlan(userId: string, name: string) {
  signIn(userId);
  const response = await createPlanRoute(postJson(API_ROUTES.plans, { name }));
  expect(response.status).toBe(200);
  const body = (await response.json()) as { data: { id: string } };
  return body.data.id;
}

async function createClassroomCode(userId: string, name: string) {
  signIn(userId);
  const response = await createClassroomCodeRoute(
    postJson(API_ROUTES.classroomCodes, { name }),
  );
  expect(response.status).toBe(200);
  const body = (await response.json()) as { data: { id: string } };
  return body.data.id;
}

describe("删除目标只读端点(GET 单资源)", () => {
  it("日历条目:本人可读规范标题,他人归一 404", async () => {
    const owner = await makeUser("cal-owner");
    const other = await makeUser("cal-other");
    const entryId = await createCalendarEntry(owner, "周会");

    signIn(owner);
    const own = await getCalendarEntryRoute(
      new Request(`${ORIGIN}/api/calendar/entries/${entryId}`),
      params(entryId),
    );
    expect(own.status).toBe(200);
    expect(await own.json()).toMatchObject({
      ok: true,
      data: { id: entryId, title: "周会" },
    });

    signIn(other);
    const foreign = await getCalendarEntryRoute(
      new Request(`${ORIGIN}/api/calendar/entries/${entryId}`),
      params(entryId),
    );
    expect(foreign.status).toBe(404);
  });

  it("计划:本人可读规范名称,他人归一 404", async () => {
    const owner = await makeUser("plan-owner");
    const other = await makeUser("plan-other");
    const planId = await createPlan(owner, "三周复习计划");

    signIn(owner);
    const own = await getPlanRoute(
      new Request(`${ORIGIN}/api/plans/${planId}`),
      params(planId),
    );
    expect(own.status).toBe(200);
    expect(await own.json()).toMatchObject({
      ok: true,
      data: { id: planId, name: "三周复习计划" },
    });

    signIn(other);
    const foreign = await getPlanRoute(
      new Request(`${ORIGIN}/api/plans/${planId}`),
      params(planId),
    );
    expect(foreign.status).toBe(404);
  });

  it("课堂代码:本人可读规范名称,他人归一 404", async () => {
    const owner = await makeUser("cls-owner");
    const other = await makeUser("cls-other");
    const codeId = await createClassroomCode(owner, "冒泡排序");

    signIn(owner);
    const own = await getClassroomCodeRoute(
      new Request(`${ORIGIN}/api/classroom/codes/${codeId}`),
      paramsCode(codeId),
    );
    expect(own.status).toBe(200);
    expect(await own.json()).toMatchObject({
      ok: true,
      data: { id: codeId, name: "冒泡排序" },
    });

    signIn(other);
    const foreign = await getClassroomCodeRoute(
      new Request(`${ORIGIN}/api/classroom/codes/${codeId}`),
      paramsCode(codeId),
    );
    expect(foreign.status).toBe(404);
  });
});

describe("删除端点不再要求 confirmRequestId(旧确认链路下线)", () => {
  it("日历条目 DELETE 无 query:本人条目删除成功且库内消失", async () => {
    const owner = await makeUser("cal-del");
    const entryId = await createCalendarEntry(owner, "待删日程");

    signIn(owner);
    const response = await deleteCalendarEntryRoute(
      new Request(`${ORIGIN}/api/calendar/entries/${entryId}`, {
        method: "DELETE",
      }),
      params(entryId),
    );

    expect(response.status).toBe(200);
    const rows = await db
      .select()
      .from(calendarEntry)
      .where(eq(calendarEntry.id, entryId));
    expect(rows).toHaveLength(0);
  });

  it("计划 DELETE 无 query:本人计划删除成功且库内消失", async () => {
    const owner = await makeUser("plan-del");
    const planId = await createPlan(owner, "待删计划");

    signIn(owner);
    const response = await deletePlanRoute(
      new Request(`${ORIGIN}/api/plans/${planId}`, { method: "DELETE" }),
      params(planId),
    );

    expect(response.status).toBe(200);
    const rows = await db.select().from(plan).where(eq(plan.id, planId));
    expect(rows).toHaveLength(0);
  });

  it("课堂代码 DELETE 无 query:本人代码删除成功且库内消失", async () => {
    const owner = await makeUser("cls-del");
    const codeId = await createClassroomCode(owner, "待删代码");

    signIn(owner);
    const response = await deleteClassroomCodeRoute(
      new Request(`${ORIGIN}/api/classroom/codes/${codeId}`, {
        method: "DELETE",
      }),
      paramsCode(codeId),
    );

    expect(response.status).toBe(200);
    const rows = await db
      .select()
      .from(classroomCode)
      .where(eq(classroomCode.id, codeId));
    expect(rows).toHaveLength(0);
  });
});
