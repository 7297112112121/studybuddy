/**
 * /api/workbench/layout 接口测试:直接调用 route handler(Request → Response),
 * 真实 Postgres(compose.dev.yaml)。getCurrentSession 依赖请求上下文,以
 * vi.mock 桩接(逐例重置)。覆盖:默认三卡、保存读回与整表覆盖、空列表持久化、
 * 跨账号隔离(AC-1/AC-5/AC-6、BR-01/BR-03/BR-04/INV-4)。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET, PUT } from "@/app/api/workbench/layout/route";
import { API_ROUTES } from "@/config/routes";
import { db } from "@/config/db";
import { user, workbenchLayout } from "@/db/schema";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";

const LAYOUT_URL = `http://localhost${API_ROUTES.workbenchLayout}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "wb", username: "wb", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(纯外键最小字段——前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `wb-layout-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `工作台接口-${tag}`,
    email: `${id}@wb.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 裸读摆放行(期望来源,不经被测查询层)。 */
function bareRows(userId: string) {
  return db
    .select()
    .from(workbenchLayout)
    .where(eq(workbenchLayout.userId, userId));
}

function get(): Request {
  return new Request(LAYOUT_URL);
}

function put(body: unknown): Request {
  return new Request(LAYOUT_URL, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("工作台摆放读取(GET /api/workbench/layout)", () => {
  it("无保存记录:返回默认三卡且顺序为今日安排→最近课堂→推荐练习", async () => {
    const userId = await makeUser("default");
    signIn(userId);

    const response = await GET(get());
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.cards).toEqual([
      "today_schedule",
      "recent_classroom",
      "recommended_practice",
    ]);
    expect(await bareRows(userId)).toHaveLength(0);
  });
});

describe("工作台摆放保存(PUT /api/workbench/layout)", () => {
  it("保存后读回:库内单行与列表一致,再次读取保留同一顺序", async () => {
    const userId = await makeUser("save");
    signIn(userId);

    const saveResponse = await PUT(
      put({ cards: ["recent_classroom", "today_schedule"] }),
    );
    const saveBody = await saveResponse.json();

    expect(saveBody.ok).toBe(true);
    const rows = await bareRows(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].cards).toEqual(["recent_classroom", "today_schedule"]);

    const readResponse = await GET(get());
    const readBody = await readResponse.json();
    expect(readBody.ok).toBe(true);
    expect(readBody.data.cards).toEqual(["recent_classroom", "today_schedule"]);
  });

  it("再次保存整表覆盖:新列表替换旧列表", async () => {
    const userId = await makeUser("overwrite");
    signIn(userId);
    await PUT(put({ cards: ["today_schedule", "recent_classroom"] }));

    const response = await PUT(put({ cards: ["recommended_practice"] }));
    const body = await response.json();

    expect(body.ok).toBe(true);
    const rows = await bareRows(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].cards).toEqual(["recommended_practice"]);
  });

  it("全部移除后保存空列表:读取返回空列表而非默认三卡", async () => {
    const userId = await makeUser("empty");
    signIn(userId);

    const saveBody = await (await PUT(put({ cards: [] }))).json();
    expect(saveBody.ok).toBe(true);
    const readBody = await (await GET(get())).json();
    expect(readBody.ok).toBe(true);
    expect(readBody.data.cards).toEqual([]);
  });

  it("跨账号隔离:甲保存不影响乙默认,乙保存不覆盖甲", async () => {
    const userA = await makeUser("iso-a");
    const userB = await makeUser("iso-b");
    signIn(userA);
    await PUT(put({ cards: ["recent_classroom"] }));

    signIn(userB);
    const bodyBBefore = await (await GET(get())).json();
    expect(bodyBBefore.ok).toBe(true);
    expect(bodyBBefore.data.cards).toEqual([
      "today_schedule",
      "recent_classroom",
      "recommended_practice",
    ]);
    await PUT(put({ cards: ["today_schedule"] }));

    signIn(userA);
    const bodyAAfter = await (await GET(get())).json();
    expect(bodyAAfter.ok).toBe(true);
    expect(bodyAAfter.data.cards).toEqual(["recent_classroom"]);
  });
});
