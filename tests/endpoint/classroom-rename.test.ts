/**
 * PUT /api/classroom/codes/{id}/name 重命名端点接口测试(AXY-39,S-3/E-2):
 * 直接调用 route handler(Request → Response),真实 Postgres。getCurrentSession
 * 桩接(逐例重置);断言以 HTTP 状态码 + body 判别;落库以裸读 classroomCode
 * 表为期望来源(禁由被测层推导);越权直证带库内回读(拒绝之外,原数据未动)。
 * 形态对齐 plan-confirm.test.ts(AXY-41)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { PUT as renamePUT } from "@/app/api/classroom/codes/[codeId]/name/route";
import { POST as createCodePOST } from "@/app/api/classroom/codes/route";
import { API_ROUTES, apiClassroomCodeName } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { classroomCode, user } from "@/db/schema";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "ren", username: "ren", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `classroom-ren-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `课堂重命名接口-${tag}`,
    email: `${id}@classroom.ren.invalid`,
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
  const [row] = await codeRowsOf(userId);
  const rows = await codeRowsOf(userId);
  return rows.filter((r) => r.name === name)[0]?.id ?? row!.id;
}

function renameRequest(codeId: string, body: unknown): Request {
  return new Request(`http://localhost${apiClassroomCodeName(codeId)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("课堂代码重命名端点(tests/endpoint/classroom-rename)", () => {
  it("成功:200,载荷为列表项形态视图,库内名称更新(S-3)", async () => {
    const userId = await makeUser("ok");
    const codeId = await createCode(userId, "旧名");
    signIn(userId);

    const response = await renamePUT(renameRequest(codeId, { name: "新名" }), {
      params: Promise.resolve({ codeId }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: { id: string; name: string; language: string; updatedAt: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data).toMatchObject({
      id: codeId,
      name: "新名",
      language: "python",
    });

    const rows = await codeRowsOf(userId);
    expect(rows[0]).toMatchObject({ id: codeId, name: "新名" });
  });

  it("重名拦截:与名下既有代码同名 → 409 唯一冲突域码,原数据未动(E-2,BR-2)", async () => {
    const userId = await makeUser("dup");
    const firstId = await createCode(userId, "甲代码");
    const secondId = await createCode(userId, "乙代码");
    signIn(userId);

    const response = await renamePUT(
      renameRequest(secondId, { name: "甲代码" }),
      { params: Promise.resolve({ codeId: secondId }) },
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "CLASSROOM_CODE_NAME_DUPLICATE",
    });

    const rows = await codeRowsOf(userId);
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.id === secondId)).toMatchObject({
      name: "乙代码",
    });
    expect(rows.find((r) => r.id === firstId)).toMatchObject({
      name: "甲代码",
    });
  });

  it("越权:乙重命名甲的代码 → 404 NOT_FOUND,甲代码原数据未动(E-1,BR-1)", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("ren-a"),
      makeUser("ren-b"),
    ]);
    const codeId = await createCode(userA, "甲的代码");
    signIn(userB);

    const response = await renamePUT(
      renameRequest(codeId, { name: "乙的改名" }),
      { params: Promise.resolve({ codeId }) },
    );
    expect(response.status).toBe(404);

    const rows = await codeRowsOf(userA);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: codeId, name: "甲的代码" });
  });

  it("非法名称:trim 后空串 → 400 INVALID_INPUT(E-2)", async () => {
    const userId = await makeUser("blank");
    const codeId = await createCode(userId, "合法名");
    signIn(userId);

    const response = await renamePUT(renameRequest(codeId, { name: "   " }), {
      params: Promise.resolve({ codeId }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ ok: false });
  });

  it("未登录:无会话 → 401(统一接口会话守卫)", async () => {
    const userId = await makeUser("anon");
    const codeId = await createCode(userId, "匿名目标");
    getCurrentSessionMock.mockReset();

    const response = await renamePUT(renameRequest(codeId, { name: "x" }), {
      params: Promise.resolve({ codeId }),
    });
    expect(response.status).toBe(401);
  });
});
