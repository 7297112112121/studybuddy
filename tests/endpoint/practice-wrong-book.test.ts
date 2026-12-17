/**
 * /api/practice/wrong-records 与 /wrong-stats 错题本读端点接口测试
 * (AXY-47):直接调用 route handler,真实 Postgres(compose.dev.yaml);
 * getCurrentSession 以 vi.mock 桩接(逐例重置)。错题前置造数直插
 * practice_wrong_record,期望来源=裸读表(禁由被测查询层推导);wire
 * 全形状契约经响应复验收口。场景编号对照 design 场景表(E-1/E-2/E-3/
 * E-5/X-3/X-4;X-1/X-2 下游异常传播由契约切面兜底码承载,前端失败态
 * 断言归组件测试)。
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET as getWrongRecordsRoute } from "@/app/api/practice/wrong-records/route";
import { GET as getWrongStatsRoute } from "@/app/api/practice/wrong-stats/route";
import { API_ROUTES } from "@/config/routes";
import { practiceWrongBookViewSchema } from "@/feature/practice/validation";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { practiceWrongRecord, user } from "@/db/schema";

const RECORDS_BASE = `http://localhost${API_ROUTES.practiceWrongRecords}`;
const STATS_BASE = `http://localhost${API_ROUTES.practiceWrongStats}`;

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩:返回登录态(userId 由测试指定)。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "practice", username: "practice", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号(前置造号不是断言目标)。 */
async function makeUser(tag: string): Promise<string> {
  const id = `wrongbook-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `错题本接口-${tag}`,
    email: `${id}@wrongbook.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 直插错题记录行(前置造数,期望来源为裸读表)。 */
async function seedWrongRecord(
  userId: string,
  overrides: Partial<typeof practiceWrongRecord.$inferInsert> = {},
): Promise<void> {
  await db.insert(practiceWrongRecord).values({
    userId,
    questionId: crypto.randomUUID(),
    questionType: "choice",
    stem: "OSI 参考模型共分为几层?",
    options: ["四层", "七层"],
    keyPoints: null,
    aiResult: null,
    missedKeyPoints: null,
    answer: "七层",
    userAnswer: "四层",
    subject: "计算机网络",
    chapter: "第三章",
    ...overrides,
  });
}

describe("GET /api/practice/wrong-records", () => {
  it("基本流【E-1】:分页读本人错题,快照字段与落库一致且 created_at 降序", async () => {
    const userId = await makeUser("basic");
    const base = Date.now();
    await seedWrongRecord(userId, {
      stem: "第一题",
      createdAt: new Date(base - 1000),
    });
    await seedWrongRecord(userId, {
      stem: "第二题",
      createdAt: new Date(base),
    });
    signIn(userId);

    const res = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=1`),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const parsed = practiceWrongBookViewSchema.parse(body.data);
    expect(parsed.records).toHaveLength(2);
    expect(parsed.records[0]!.stem).toBe("第二题");
    expect(parsed.records[1]!.stem).toBe("第一题");
    expect(parsed.page).toBe(1);
    expect(parsed.hasMore).toBe(false);
    // 快照字段原样回显(BR-04)
    expect(parsed.records[0]).toMatchObject({
      answer: "七层",
      userAnswer: "四层",
      chapter: "第三章",
      options: ["四层", "七层"],
    });
  });

  it("本人范围限定(BR-01 负例):他人错题不出现【E-1】", async () => {
    const me = await makeUser("me");
    const other = await makeUser("other");
    await seedWrongRecord(me, { stem: "我的错题" });
    await seedWrongRecord(other, { stem: "他人错题" });
    signIn(me);

    const res = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=1`),
    );
    const body = await res.json();
    expect(body.data.records).toHaveLength(1);
    expect(body.data.records[0].stem).toBe("我的错题");
  });

  it("全空态【E-2】:无错题返回空清单,total 0", async () => {
    const userId = await makeUser("empty");
    signIn(userId);

    const res = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=1`),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.records).toEqual([]);
    expect(body.data.total).toBe(0);
    expect(body.data.hasMore).toBe(false);
  });

  it("翻页【E-3】:25 条按页大小 20 切页,page=2 取余量且 hasMore=false", async () => {
    const userId = await makeUser("page");
    const base = Date.now();
    for (let i = 0; i < 25; i += 1) {
      await seedWrongRecord(userId, {
        stem: `错题-${i}`,
        createdAt: new Date(base - i * 1000),
      });
    }
    signIn(userId);

    const page1 = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=1`),
    );
    const body1 = await page1.json();
    expect(body1.data.records).toHaveLength(20);
    expect(body1.data.total).toBe(25);
    expect(body1.data.hasMore).toBe(true);
    expect(body1.data.records[0].stem).toBe("错题-0");

    const page2 = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=2`),
    );
    const body2 = await page2.json();
    expect(body2.data.records).toHaveLength(5);
    expect(body2.data.hasMore).toBe(false);
  });

  it("越界页码【E-5】:超界 page 返回空清单与 hasMore=false", async () => {
    const userId = await makeUser("over");
    await seedWrongRecord(userId, {});
    signIn(userId);

    const res = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=99`),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.records).toEqual([]);
    expect(body.data.hasMore).toBe(false);
  });

  it("page 参数非法【X-3】:0/非整数归 400 INVALID_INPUT", async () => {
    const userId = await makeUser("invalid");
    signIn(userId);

    for (const page of ["0", "abc", "1.5"]) {
      const res = await getWrongRecordsRoute(
        new Request(`${RECORDS_BASE}?page=${page}`),
      );
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe("INVALID_INPUT");
    }
  });

  it("无会话【X-4】:归 UNAUTHORIZED(401)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const res = await getWrongRecordsRoute(
      new Request(`${RECORDS_BASE}?page=1`),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("UNAUTHORIZED");
  });
});

describe("GET /api/practice/wrong-stats", () => {
  it("基本流【E-1/BR-02/BR-03】:计数=答错次数逐次累加,降序且同计数章节字典序稳定", async () => {
    const userId = await makeUser("stats");
    // 章节甲 3 次(逐次不去重 BR-02)、乙 2 次、丙 2 次(同计数按字典序乙<丙)、丁 1 次
    for (let i = 0; i < 3; i += 1) {
      await seedWrongRecord(userId, { chapter: "章节甲" });
    }
    for (let i = 0; i < 2; i += 1) {
      await seedWrongRecord(userId, { chapter: "章节丙" });
    }
    for (let i = 0; i < 2; i += 1) {
      await seedWrongRecord(userId, { chapter: "章节乙" });
    }
    await seedWrongRecord(userId, { chapter: "章节丁" });
    signIn(userId);

    const res = await getWrongStatsRoute(new Request(STATS_BASE));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.items).toEqual([
      { chapter: "章节甲", count: 3 },
      { chapter: "章节乙", count: 2 },
      { chapter: "章节丙", count: 2 },
      { chapter: "章节丁", count: 1 },
    ]);
  });

  it("全空态【E-2】:无错题返回空分布", async () => {
    const userId = await makeUser("stats-empty");
    signIn(userId);

    const res = await getWrongStatsRoute(new Request(STATS_BASE));
    const body = await res.json();
    expect(body.data.items).toEqual([]);
  });

  it("无会话【X-4】:归 UNAUTHORIZED(401)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const res = await getWrongStatsRoute(new Request(STATS_BASE));
    expect(res.status).toBe(401);
  });
});
