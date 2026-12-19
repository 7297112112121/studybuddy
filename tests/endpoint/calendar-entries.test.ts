/**
 * /api/calendar/entries 端点接口测试:直接调用 route handler
 * (Request → Response),真实 Postgres(compose.dev.yaml)。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 * 断言以 HTTP 状态码 + body 判别;落库/读回以裸读 calendarEntry 表为
 * 期望来源(禁由被测查询层推导);wire 全形状契约经响应契约 schema
 * 复验收口。
 */
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { DELETE, PUT } from "@/app/api/calendar/entries/[id]/route";
import { GET, POST } from "@/app/api/calendar/entries/route";
import { calendarEntryViewSchema } from "@/feature/calendar/validation";
import { API_ROUTES, apiCalendarEntry } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { calendarEntry, user } from "@/db/schema";

const BASE = `http://localhost${API_ROUTES.calendarEntries}`;
const ORIGIN = "http://localhost";

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
});

/** 会话桩：返回登录态（userId 由测试指定）。 */
function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "cal", username: "cal", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

/** 直插 user 行造号（纯外键最小字段——前置造号不是断言目标）。 */
async function makeUser(tag: string): Promise<string> {
  const id = `cal-ent-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `日历接口-${tag}`,
    email: `${id}@cal.ent.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  return id;
}

/** 裸读 calendarEntry 作期望来源（期望值独立于被测查询层）。 */
function entriesOf(userId: string) {
  return db
    .select()
    .from(calendarEntry)
    .where(eq(calendarEntry.userId, userId));
}

const input = (
  date: string,
  title: string,
  startTime: string | null,
  endTime: string | null,
  content: string | null = null,
) => ({ date, title, content, startTime, endTime });

function postJson(body: unknown): Promise<Response> {
  return POST(
    new Request(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function entryUrl(id: string): string {
  return `${ORIGIN}${apiCalendarEntry(id)}`;
}

function putJson(id: string, body: unknown): Promise<Response> {
  return PUT(
    new Request(entryUrl(id), {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

function del(id: string): Promise<Response> {
  return DELETE(new Request(entryUrl(id), { method: "DELETE" }), {
    params: Promise.resolve({ id }),
  });
}

describe("/api/calendar/entries（tests/endpoint/calendar/entries）", () => {
  it("无会话：GET/POST/PUT/DELETE 各归一 UNAUTHORIZED（401）", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const getResponse = await GET(new Request(`${BASE}?week=2026-11-16`));
    expect(getResponse.status).toBe(401);
    expect(await getResponse.json()).toEqual({
      ok: false,
      error: "UNAUTHORIZED",
    });
    const postResponse = await postJson(input("2026-11-17", "x", null, null));
    expect(postResponse.status).toBe(401);
    const putResponse = await putJson(
      "e1",
      input("2026-11-17", "x", null, null),
    );
    expect(putResponse.status).toBe(401);
    const deleteResponse = await del("e1");
    expect(deleteResponse.status).toBe(401);
  });

  it("非法入参：title 空 → 400 INVALID_INPUT + fieldErrors.title", async () => {
    const userId = await makeUser("invalid");
    signIn(userId);

    const response = await postJson(input("2026-11-17", "", null, null));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { title: "calendar.error.titleRequired" },
    });
  });

  it("非法入参：开始=结束 2026-11-17T14:00 → 400 + fieldErrors.endTime 为 endTimeAfterStart key", async () => {
    const userId = await makeUser("invalid2");
    signIn(userId);

    const response = await postJson(
      input("2026-11-17", "x", "2026-11-17T14:00", "2026-11-17T14:00"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { endTime: "calendar.error.endTimeAfterStart" },
    });
  });

  it("非法入参：跨日结束早于开始（12-21 09:00 → 12-20 23:59）→ 400 endTimeAfterStart", async () => {
    const userId = await makeUser("invalid-cross-order");
    signIn(userId);

    const response = await postJson(
      input("2026-12-21", "x", "2026-12-21T09:00", "2026-12-20T23:59"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { endTime: "calendar.error.endTimeAfterStart" },
    });
  });

  it("非法入参(AXY-34 BR-09)：仅开始(2026-11-17T14:00, null) → 400 + fieldErrors.endTime 为 endTimeRequired key", async () => {
    const userId = await makeUser("invalid3");
    signIn(userId);

    const response = await postJson(
      input("2026-11-17", "x", "2026-11-17T14:00", null),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { endTime: "calendar.error.endTimeRequired" },
    });
  });

  it("非法入参：结束时刻非法（2026-11-17T14:60）→ 400 + fieldErrors.endTime invalidTime", async () => {
    const userId = await makeUser("invalid-time");
    signIn(userId);

    const response = await postJson(
      input("2026-11-17", "x", "2026-11-17T14:00", "2026-11-17T14:60"),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      ok: false,
      error: "INVALID_INPUT",
      fieldErrors: { endTime: "calendar.error.invalidTime" },
    });
  });

  it("未命中 id：PUT/DELETE → 404 NOT_FOUND", async () => {
    const userId = await makeUser("miss");
    signIn(userId);

    const putResponse = await putJson(
      crypto.randomUUID(),
      input("2026-11-17", "x", null, null),
    );
    expect(putResponse.status).toBe(404);
    expect(await putResponse.json()).toEqual({ ok: false, error: "NOT_FOUND" });
    const deleteResponse = await del(crypto.randomUUID());
    expect(deleteResponse.status).toBe(404);
  });

  it("越权：乙会话调甲 entryId 的 PUT/DELETE → 404 NOT_FOUND，甲数据原样", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("ow-a"),
      makeUser("ow-b"),
    ]);
    signIn(userA);
    await postJson(
      input("2026-11-17", "甲的条目", "2026-11-17T14:00", "2026-11-17T15:30"),
    );
    const ownRows = await entriesOf(userA);
    expect(ownRows).toHaveLength(1);
    const entryId = ownRows[0]!.id;

    signIn(userB);
    const putResponse = await putJson(
      entryId,
      input("2026-11-17", "乙的篡改", null, null),
    );
    expect(putResponse.status).toBe(404);
    const deleteResponse = await del(entryId);
    expect(deleteResponse.status).toBe(404);

    signIn(userA);
    const rows = await entriesOf(userA);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "甲的条目",
      startTime: "2026-11-17 14:00:00",
    });
  });

  it("合法创建：200 读回新建条目视图(AI 工具消费 entryId)且裸读行字段完整", async () => {
    const userId = await makeUser("create");
    signIn(userId);

    const postResponse = await postJson(
      input(
        "2026-11-17",
        "高数复习",
        "2026-11-17T14:00",
        "2026-11-17T15:30",
        "重点看例题",
      ),
    );
    expect(postResponse.status).toBe(200);
    const postBody = (await postResponse.json()) as {
      ok: boolean;
      data: { id: string; date: string; title: string; startTime: string };
    };
    expect(postBody.ok).toBe(true);
    expect(postBody.data.id).toEqual(expect.any(String));
    expect(postBody.data.date).toBe("2026-11-17");
    expect(postBody.data.title).toBe("高数复习");
    expect(postBody.data.startTime).toBe("2026-11-17T14:00");

    const rows = await entriesOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entryDate: "2026-11-17",
      title: "高数复习",
      content: "重点看例题",
      startTime: "2026-11-17 14:00:00",
      endTime: "2026-11-17 15:30:00",
    });
  });

  it("跨日创建：date 与开始日期不一致 → 所属日期归一为开始日期（BR-04）", async () => {
    const userId = await makeUser("cross-create");
    signIn(userId);

    const postResponse = await postJson(
      input(
        "2026-12-19",
        "跨日复习",
        "2026-12-20T09:00",
        "2026-12-22T18:00",
        "跨天安排",
      ),
    );
    expect(postResponse.status).toBe(200);
    const postBody = (await postResponse.json()) as {
      ok: boolean;
      data: {
        date: string;
        startTime: string;
        endTime: string;
      };
    };
    expect(postBody.data).toMatchObject({
      date: "2026-12-20",
      startTime: "2026-12-20T09:00",
      endTime: "2026-12-22T18:00",
    });

    const rows = await entriesOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      entryDate: "2026-12-20",
      startTime: "2026-12-20 09:00:00",
      endTime: "2026-12-22 18:00:00",
    });
  });

  it("GET 月读/周读：读回新建条目（data 长 1 + title 字面）", async () => {
    const userId = await makeUser("readback");
    signIn(userId);
    await postJson(
      input("2026-11-17", "高数复习", "2026-11-17T14:00", "2026-11-17T15:30"),
    );

    const monthResponse = await GET(
      new Request(`${BASE}?view=month&month=2026-11`),
    );
    expect(monthResponse.status).toBe(200);
    const monthBody = (await monthResponse.json()) as {
      ok: boolean;
      data: { title: string }[];
    };
    expect(monthBody.ok).toBe(true);
    expect(monthBody.data).toHaveLength(1);
    expect(monthBody.data[0]?.title).toBe("高数复习");

    const weekResponse = await GET(new Request(`${BASE}?week=2026-11-16`));
    expect(weekResponse.status).toBe(200);
    const weekBody = (await weekResponse.json()) as {
      ok: boolean;
      data: unknown[];
    };
    expect(weekBody.ok).toBe(true);
    expect(weekBody.data).toHaveLength(1);
  });

  it("合法更新：PUT → 200 且裸读行已改（content 未带归一清空）", async () => {
    const userId = await makeUser("update");
    signIn(userId);
    await postJson(input("2026-11-17", "旧标题", null, null));
    const [created] = await entriesOf(userId);
    const entryId = created!.id;

    const putResponse = await putJson(
      entryId,
      input("2026-11-17", "新标题", "2026-11-17T09:00", "2026-11-17T10:00"),
    );
    expect(putResponse.status).toBe(200);

    const rows = await entriesOf(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      title: "新标题",
      content: null, // 更新未带 content → 归一清空
      startTime: "2026-11-17 09:00:00",
      endTime: "2026-11-17 10:00:00",
    });
  });

  it("合法删除：DELETE → 200 且裸读行消失", async () => {
    const userId = await makeUser("delete");
    signIn(userId);
    await postJson(input("2026-11-17", "待删条目", null, null));
    const [created] = await entriesOf(userId);
    const entryId = created!.id;

    const deleteResponse = await del(entryId);
    expect(deleteResponse.status).toBe(200);

    expect(await entriesOf(userId)).toHaveLength(0);
  });

  it("R4 重叠并存：同账号同日两时段重叠条目均写入成功", async () => {
    const userId = await makeUser("overlap");
    signIn(userId);

    expect(
      (
        await postJson(
          input(
            "2026-11-17",
            "高数复习",
            "2026-11-17T14:00",
            "2026-11-17T15:30",
          ),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await postJson(
          input(
            "2026-11-17",
            "英语听力",
            "2026-11-17T14:30",
            "2026-11-17T15:00",
          ),
        )
      ).status,
    ).toBe(200);

    expect(await entriesOf(userId)).toHaveLength(2);
  });

  it("R6/R7 月读隔离：甲乙各建一条，GET 月读各仅见己", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("iso-a"),
      makeUser("iso-b"),
    ]);
    signIn(userA);
    await postJson(input("2026-11-17", "甲的条目", null, null));
    signIn(userB);
    await postJson(input("2026-11-17", "乙的条目", null, null));

    signIn(userA);
    const bodyA = (await (
      await GET(new Request(`${BASE}?view=month&month=2026-11`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(bodyA.data.map((r) => r.title)).toEqual(["甲的条目"]);

    signIn(userB);
    const bodyB = (await (
      await GET(new Request(`${BASE}?view=month&month=2026-11`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(bodyB.data.map((r) => r.title)).toEqual(["乙的条目"]);
  });

  it("R5 过去日期：'2026-01-01' 可写可查", async () => {
    const userId = await makeUser("past");
    signIn(userId);

    const postResponse = await postJson(
      input("2026-01-01", "元旦补记", null, null),
    );
    expect(postResponse.status).toBe(200);

    const body = (await (
      await GET(new Request(`${BASE}?view=month&month=2026-01`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(body.data.map((r) => r.title)).toEqual(["元旦补记"]);
  });

  it("区间边界：条目仅落所选月，邻月不串月", async () => {
    const userId = await makeUser("range");
    signIn(userId);
    await postJson(input("2026-11-30", "本月末", null, null));
    await postJson(input("2026-12-01", "次月初", null, null));

    // 裸读真值：两行落库且日期字面正确
    const rows = await entriesOf(userId);
    expect(rows.map((r) => [r.entryDate, r.title]).sort()).toEqual([
      ["2026-11-30", "本月末"],
      ["2026-12-01", "次月初"],
    ]);

    const nov = (await (
      await GET(new Request(`${BASE}?view=month&month=2026-11`))
    ).json()) as { data: { title: string }[] };
    const dec = (await (
      await GET(new Request(`${BASE}?view=month&month=2026-12`))
    ).json()) as { data: { title: string }[] };
    expect(nov.data.map((r) => r.title)).toEqual(["本月末"]);
    expect(dec.data.map((r) => r.title)).toEqual(["次月初"]);
  });

  it("周读区间过滤：仅返回该周（周一..周日），邻周条目不出现", async () => {
    const userId = await makeUser("wk-range");
    signIn(userId);
    await postJson(input("2026-11-16", "周一安排", null, null));
    await postJson(input("2026-11-22", "周日安排", null, null));
    await postJson(input("2026-11-15", "上周条目", null, null));
    await postJson(input("2026-11-23", "下周条目", null, null));

    // 裸读真值：四行落库且日期字面正确
    const rows = await entriesOf(userId);
    expect(rows.map((r) => r.entryDate).sort()).toEqual([
      "2026-11-15",
      "2026-11-16",
      "2026-11-22",
      "2026-11-23",
    ]);

    const body = (await (
      await GET(new Request(`${BASE}?week=2026-11-16`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(body.data.map((r) => r.title)).toEqual(["周一安排", "周日安排"]);
  });

  it("跨月周：'2026-11-30' 锚点同时取到 11-30 与 12-01（Review Focus 3）", async () => {
    const userId = await makeUser("wk-cross");
    signIn(userId);
    await postJson(input("2026-11-30", "月末条目", null, null));
    await postJson(input("2026-12-01", "月初条目", null, null));

    // 裸读真值：两行落库且日期字面正确
    const rows = await entriesOf(userId);
    expect(rows.map((r) => r.entryDate).sort()).toEqual([
      "2026-11-30",
      "2026-12-01",
    ]);

    const body = (await (
      await GET(new Request(`${BASE}?week=2026-11-30`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(body.data.map((r) => r.title)).toEqual(["月末条目", "月初条目"]);
  });

  it("周读隔离与空周：乙的周查询不含甲条目，空周返回空数组", async () => {
    const [userA, userB] = await Promise.all([
      makeUser("wk-a"),
      makeUser("wk-b"),
    ]);
    signIn(userA);
    await postJson(
      input("2026-11-18", "甲的条目", "2026-11-18T09:00", "2026-11-18T10:00"),
    );

    signIn(userB);
    const bodyB = (await (
      await GET(new Request(`${BASE}?week=2026-11-16`))
    ).json()) as { ok: boolean; data: unknown[] };
    expect(bodyB.data).toEqual([]);

    signIn(userA);
    const bodyA = (await (
      await GET(new Request(`${BASE}?week=2026-11-16`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(bodyA.data).toHaveLength(1);
    expect(bodyA.data[0]?.title).toBe("甲的条目");
  });

  it("周读排序与契约形状：无时间在前、按开始日期时间升序；data 过响应契约 schema", async () => {
    const userId = await makeUser("wk-order");
    signIn(userId);
    await postJson(
      input("2026-11-18", "下午条目", "2026-11-18T14:00", "2026-11-18T15:00"),
    );
    await postJson(input("2026-11-18", "全天条目", null, null));
    await postJson(
      input("2026-11-18", "上午条目", "2026-11-18T09:00", "2026-11-18T10:00"),
    );
    await postJson(input("2026-11-17", "前一天条目", null, null));
    await postJson(
      input(
        "2026-11-18",
        "契约条目",
        "2026-11-18T09:30",
        "2026-11-18T10:00",
        "备注",
      ),
    );

    const body = (await (
      await GET(new Request(`${BASE}?week=2026-11-16`))
    ).json()) as { ok: boolean; data: unknown[] };

    const parsed = z.array(calendarEntryViewSchema).parse(body.data);
    expect(parsed.map((r) => r.title)).toEqual([
      "前一天条目",
      "全天条目",
      "上午条目",
      "契约条目",
      "下午条目",
    ]);
    const contract = parsed.find((r) => r.title === "契约条目")!;
    expect(contract).toMatchObject({
      date: "2026-11-18",
      content: "备注",
      startTime: "2026-11-18T09:30",
      endTime: "2026-11-18T10:00",
    });
  });

  it("跨日周读重叠：12-20 09:00 → 12-22 18:00 在覆盖周的下一周仍可查回，非覆盖周不出现", async () => {
    const userId = await makeUser("cross-week");
    signIn(userId);
    await postJson(
      input("2026-12-20", "跨日复习", "2026-12-20T09:00", "2026-12-22T18:00"),
    );

    const coveredWeek = (await (
      await GET(new Request(`${BASE}?week=2026-12-21`))
    ).json()) as { ok: boolean; data: { title: string }[] };
    expect(coveredWeek.data.map((r) => r.title)).toEqual(["跨日复习"]);

    const nonCoveredWeek = (await (
      await GET(new Request(`${BASE}?week=2026-12-07`))
    ).json()) as { ok: boolean; data: unknown[] };
    expect(nonCoveredWeek.data).toEqual([]);
  });

  it("跨月跨年重叠：12-31 22:00 → 01-01 02:00 在两个月的月读与跨年周均可见", async () => {
    const userId = await makeUser("cross-month");
    signIn(userId);
    await postJson(
      input("2026-12-31", "跨年安排", "2026-12-31T22:00", "2027-01-01T02:00"),
    );

    const dec = (await (
      await GET(new Request(`${BASE}?view=month&month=2026-12`))
    ).json()) as { data: { title: string }[] };
    const jan = (await (
      await GET(new Request(`${BASE}?view=month&month=2027-01`))
    ).json()) as { data: { title: string }[] };
    const week = (await (
      await GET(new Request(`${BASE}?week=2026-12-28`))
    ).json()) as { data: { title: string }[] };
    expect(dec.data.map((r) => r.title)).toEqual(["跨年安排"]);
    expect(jan.data.map((r) => r.title)).toEqual(["跨年安排"]);
    expect(week.data.map((r) => r.title)).toEqual(["跨年安排"]);
  });

  it("零点边界：结束恰为次日 00:00 不计入次日周读（半开区间）", async () => {
    const userId = await makeUser("midnight");
    signIn(userId);
    await postJson(
      input("2026-12-20", "到零点", "2026-12-20T20:00", "2026-12-21T00:00"),
    );

    const startWeek = (await (
      await GET(new Request(`${BASE}?week=2026-12-14`))
    ).json()) as { data: { title: string }[] };
    const nextWeek = (await (
      await GET(new Request(`${BASE}?week=2026-12-21`))
    ).json()) as { data: unknown[] };
    expect(startWeek.data.map((r) => r.title)).toEqual(["到零点"]);
    expect(nextWeek.data).toEqual([]);
  });

  it("存量仅开始条目（endTime null）读视图兼容：完整日期时间 + null 通过响应契约", async () => {
    const userId = await makeUser("legacy-start-only");
    await db.insert(calendarEntry).values({
      userId,
      entryDate: "2026-11-17",
      title: "存量仅开始",
      content: null,
      startTime: "2026-11-17 09:00:00",
      endTime: null,
    });

    signIn(userId);
    const response = await GET(new Request(`${BASE}?week=2026-11-16`));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      data: unknown[];
    };
    const parsed = z.array(calendarEntryViewSchema).parse(body.data);
    expect(parsed).toEqual([
      {
        id: expect.any(String),
        date: "2026-11-17",
        title: "存量仅开始",
        content: null,
        startTime: "2026-11-17T09:00",
        endTime: null,
      },
    ]);
  });
});
