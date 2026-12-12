/**
 * /api/classroom/draft 端点接口测试:直接调用 route handler
 * (Request → Response),真实 Postgres(compose.dev.yaml)。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 * 断言以 body 判别联合收口;落库/读回以裸读 classroomDraft 表为期望来源
 * (禁由被测查询层推导);覆盖:空态读、创建、覆盖自转、字段级校验、
 * 跨用户隔离与未登录拦截。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET, PUT } from "@/app/api/classroom/draft/route";
import { API_ROUTES } from "@/config/routes";
import { classroomDraftViewSchema } from "@/feature/classroom/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { classroomDraft, user } from "@/db/schema";

const DRAFT_URL = `http://localhost${API_ROUTES.classroomDraft}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "cls", username: "cls", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(纯外键最小字段——前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `cls-draft-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `课堂接口-${tag}`,
    email: `${id}@cls.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 裸读草稿行(期望来源,不经被测查询层)。 */
async function bareRow(userId: string) {
  const rows = await db
    .select()
    .from(classroomDraft)
    .where(eq(classroomDraft.userId, userId));
  return rows;
}

function putRequest(body: unknown): Request {
  return new Request(DRAFT_URL, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

describe("GET /api/classroom/draft", () => {
  it("未登录:UNAUTHORIZED 拒读", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await GET(new Request(DRAFT_URL));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("从未保存过:载荷为 null(空态判定锚记录不存在)", async () => {
    const userId = await makeUser("empty");
    signIn(userId);

    const response = await GET(new Request(DRAFT_URL));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toBeNull();
    expect(await bareRow(userId)).toHaveLength(0);
  });

  it("已有草稿:载荷为视图 wire 全形状(updatedAt 为 ISO 字符串)", async () => {
    const userId = await makeUser("restore");
    signIn(userId);
    await db.insert(classroomDraft).values({
      userId,
      content: "print(1)",
      language: "python",
    });

    const response = await GET(new Request(DRAFT_URL));
    const body = await response.json();

    expect(body.ok).toBe(true);
    const view = classroomDraftViewSchema.parse(body.data);
    expect(view.content).toBe("print(1)");
    expect(view.language).toBe("python");
    expect(Number.isNaN(Date.parse(view.updatedAt))).toBe(false);
  });
});

describe("PUT /api/classroom/draft", () => {
  it("未登录:UNAUTHORIZED 拒写", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await PUT(
      putRequest({ content: "x", language: "python" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });

  it("首次保存:创建草稿行(内容+语言)", async () => {
    const userId = await makeUser("create");
    signIn(userId);

    const response = await PUT(
      putRequest({ content: "x=1", language: "javascript" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    const rows = await bareRow(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("x=1");
    expect(rows[0].language).toBe("javascript");
  });

  it("再次保存:覆盖自转,仍单行(后写胜出,无版本历史)", async () => {
    const userId = await makeUser("overwrite");
    signIn(userId);
    await db.insert(classroomDraft).values({
      userId,
      content: "old",
      language: "python",
    });

    const response = await PUT(putRequest({ content: "new", language: "cpp" }));
    const body = await response.json();

    expect(body.ok).toBe(true);
    const rows = await bareRow(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("new");
    expect(rows[0].language).toBe("cpp");
  });

  it("保存空内容:记录仍存在(空内容不是空态,BR-04)", async () => {
    const userId = await makeUser("blank");
    signIn(userId);

    const response = await PUT(putRequest({ content: "", language: "python" }));
    const body = await response.json();

    expect(body.ok).toBe(true);
    const rows = await bareRow(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0].content).toBe("");
  });

  it("语言档位非法:INVALID_INPUT 且 fieldErrors 指向 language", async () => {
    const userId = await makeUser("badlang");
    signIn(userId);

    const response = await PUT(putRequest({ content: "x", language: "ruby" }));
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors.language).toBeDefined();
    expect(await bareRow(userId)).toHaveLength(0);
  });

  it("内容超 64KB 上限:INVALID_INPUT 且 fieldErrors 指向 content(BR-05)", async () => {
    const userId = await makeUser("toolong");
    signIn(userId);

    const response = await PUT(
      putRequest({ content: "a".repeat(65537), language: "python" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors.content).toBeDefined();
    expect(await bareRow(userId)).toHaveLength(0);
  });

  it("跨用户隔离:学生甲写入后,学生乙读仍为空态", async () => {
    const userA = await makeUser("a");
    const userB = await makeUser("b");
    signIn(userA);
    await PUT(putRequest({ content: "mine", language: "python" }));

    signIn(userB);
    const response = await GET(new Request(DRAFT_URL));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toBeNull();
  });
});
