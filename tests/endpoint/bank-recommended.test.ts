/**
 * /api/bank/recommended 推荐练习接口测试:直接调用 route handler(Request →
 * Response),真实 Postgres(compose.dev.yaml)。getCurrentSession 依赖请求
 * 上下文,以 vi.mock 桩接(逐例重置)。覆盖:空库 null、最近新增题目所在
 * 科目/章节、并列排序与账号隔离(BR-07/BR-08)。
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET } from "@/app/api/bank/recommended/route";
import { API_ROUTES } from "@/config/routes";
import { db } from "@/config/db";
import { bankQuestion, user } from "@/db/schema";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";

const RECOMMENDED_URL = `http://localhost${API_ROUTES.bankRecommended}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "bank", username: "bank", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(纯外键最小字段——前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `bank-rec-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `推荐接口-${tag}`,
    email: `${id}@bank.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 直插题目行(造数;createdAt 显式给定以锚定推荐排序)。 */
async function insertQuestion(
  userId: string,
  subject: string,
  chapter: string,
  createdAt: Date,
): Promise<void> {
  await db.insert(bankQuestion).values({
    userId,
    questionType: "true_false",
    stem: `${subject}-${chapter} 题干`,
    options: null,
    answer: "对",
    keyPoints: null,
    subject,
    chapter,
    createdAt,
  });
}

function get(): Request {
  return new Request(RECOMMENDED_URL);
}

describe("推荐练习读取(GET /api/bank/recommended)", () => {
  it("题库为空:返回 null(空态数据源)", async () => {
    const userId = await makeUser("empty");
    signIn(userId);

    const response = await GET(get());
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toBeNull();
  });

  it("多科目多章节:返回最近新增题目所在科目与章节", async () => {
    const userId = await makeUser("latest");
    signIn(userId);
    await insertQuestion(
      userId,
      "Computer Networks",
      "Chapter 1",
      new Date("2026-12-01T00:00:00Z"),
    );
    await insertQuestion(
      userId,
      "Algebra",
      "Chapter 2",
      new Date("2026-12-10T00:00:00Z"),
    );

    const response = await GET(get());
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toEqual({
      subject: "Algebra",
      chapter: "Chapter 2",
    });
  });

  it("新增时间并列:按科目、章节名升序取首个", async () => {
    const userId = await makeUser("tie");
    signIn(userId);
    const sameTime = new Date("2026-12-05T00:00:00Z");
    await insertQuestion(userId, "Alpha", "Chapter B", sameTime);
    await insertQuestion(userId, "Alpha", "Chapter A", sameTime);

    const response = await GET(get());
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toEqual({
      subject: "Alpha",
      chapter: "Chapter A",
    });
  });

  it("账号隔离:他人题库不参与本人推荐(本人空库返回 null)", async () => {
    const owner = await makeUser("owner");
    const other = await makeUser("other");
    await insertQuestion(
      owner,
      "Algebra",
      "Chapter 2",
      new Date("2026-12-10T00:00:00Z"),
    );
    signIn(other);

    const response = await GET(get());
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toBeNull();
  });
});
