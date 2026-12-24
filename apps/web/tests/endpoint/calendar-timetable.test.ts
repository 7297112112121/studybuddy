/**
 * 课表端点族接口测试(AXY-63):直调 route handler + 真实 Postgres
 * (compose.dev.yaml)。覆盖手动创建、周查询展开、单双周/起止周、整门改删、
 * 重复上传不去重、PDF 无法识别/草稿非法整份不写、账号隔离。
 * 提取边界 extractPdfPageTexts 经 vi.mock 桩接(库待 ADR);规则解析用真实现。
 */
import { and, eq } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

const { getCurrentSessionMock, extractMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  extractMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));
vi.mock("@/feature/calendar/domain/timetable-pdf", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/feature/calendar/domain/timetable-pdf")
    >();
  return { ...actual, extractPdfPageTexts: extractMock };
});

import { DELETE, PUT } from "@/app/api/calendar/timetable-courses/[id]/route";
import { GET, POST } from "@/app/api/calendar/timetable-courses/route";
import { POST as uploadPOST } from "@/app/api/calendar/timetable-courses/upload/route";
import { db } from "@/config/db";
import { API_ROUTES, apiTimetableCourse } from "@/config/routes";
import { API_ERROR } from "@/config/error";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { PdfTextPage } from "@/feature/calendar/domain/timetable-pdf";
import { timetableCourse, user } from "@/db/schema";

const ORIGIN = "http://localhost";
const FIRST_MONDAY = "2026-09-07";

afterAll(async () => {
  await db.$client.end();
});

const createdUserIds: string[] = [];

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  extractMock.mockReset();
});

afterEach(async () => {
  for (const userId of createdUserIds.splice(0)) {
    await db.delete(timetableCourse).where(eq(timetableCourse.userId, userId));
    await db.delete(user).where(eq(user.id, userId));
  }
});

function signIn(userId: string): void {
  const session: AuthSession = {
    user: { id: userId, name: "timetable", username: "tt", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

async function makeUser(tag: string): Promise<string> {
  const id = `cal-tt-${tag}-${crypto.randomUUID().slice(0, 8)}`;
  await db.insert(user).values({
    id,
    name: `课表接口-${tag}`,
    email: `${id}@cal.tt.invalid`,
    username: id,
    agreementVersion: "v1",
    agreedAt: new Date(),
  });
  createdUserIds.push(id);
  return id;
}

function manualInput(overrides: Record<string, unknown> = {}) {
  return {
    title: "高等数学",
    content: "场地:A101 教师:张三",
    weekday: 3,
    startTime: "08:00",
    endTime: "09:40",
    startWeek: 1,
    endWeek: 16,
    weekParity: "all",
    firstWeekMonday: FIRST_MONDAY,
    ...overrides,
  };
}

function pdfDataUrl(): string {
  const bytes = new TextEncoder().encode("%PDF-1.4 synthetic");
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:application/pdf;base64,${btoa(binary)}`;
}

/** 合成版面:周一 1-2 节「高等数学」1-16 周 + 周二 1-2 节「英语」1-8 周。 */
function validPages(): PdfTextPage[] {
  return [
    {
      items: [
        { text: "时间段", x: 0, y: 0 },
        { text: "节次", x: 45, y: 0 },
        { text: "星期一", x: 120, y: 0 },
        { text: "星期二", x: 200, y: 0 },
        { text: "星期三", x: 280, y: 0 },
        { text: "星期四", x: 360, y: 0 },
        { text: "星期五", x: 440, y: 0 },
        { text: "星期六", x: 520, y: 0 },
        { text: "星期日", x: 600, y: 0 },
        { text: "1", x: 45, y: 20 },
        { text: "09:00", x: 0, y: 18 },
        { text: "09:40", x: 0, y: 24 },
        { text: "2", x: 45, y: 40 },
        { text: "09:41", x: 0, y: 38 },
        { text: "10:20", x: 0, y: 44 },
        { text: "高等数学", x: 120, y: 20 },
        { text: "(1-2节)1-16周/场地:A101/教师:张三", x: 120, y: 30 },
        { text: "英语", x: 200, y: 20 },
        { text: "(1-2节)1-8周/场地:B203/教师:李四", x: 200, y: 30 },
      ],
    },
  ];
}

function postJson(path: string, body: unknown): Promise<Response> {
  return POST(
    new Request(`${ORIGIN}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function uploadJson(body: unknown): Promise<Response> {
  return uploadPOST(
    new Request(`${ORIGIN}${API_ROUTES.timetableCoursesUpload}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

function getWeek(week: string): Promise<Response> {
  return GET(
    new Request(`${ORIGIN}${API_ROUTES.timetableCourses}?week=${week}`),
  );
}

function putJson(courseId: string, body: unknown): Promise<Response> {
  return PUT(
    new Request(`${ORIGIN}${apiTimetableCourse(courseId)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: courseId }) },
  );
}

function deleteRequest(courseId: string): Promise<Response> {
  return DELETE(
    new Request(`${ORIGIN}${apiTimetableCourse(courseId)}`, {
      method: "DELETE",
    }),
    { params: Promise.resolve({ id: courseId }) },
  );
}

describe("手动创建与周查询展开", () => {
  it("创建课程 → 第 1-16 周每周三出现课程日程,第 17 周不出现;重复创建不去重", async () => {
    const userId = await makeUser("a");
    signIn(userId);

    const first = await postJson(API_ROUTES.timetableCourses, manualInput());
    expect(first.status).toBe(200);
    await postJson(API_ROUTES.timetableCourses, manualInput());

    const rows = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, userId));
    expect(rows).toHaveLength(2);

    const week1 = await getWeek(FIRST_MONDAY);
    const week1Body = await week1.json();
    expect(week1.status).toBe(200);
    expect(week1Body.ok).toBe(true);
    expect(week1Body.data).toHaveLength(2);
    for (const item of week1Body.data) {
      expect(item).toMatchObject({
        date: "2026-09-09",
        title: "高等数学",
        content: "场地:A101 教师:张三",
        startTime: "2026-09-09T08:00",
        endTime: "2026-09-09T09:40",
      });
    }

    const week17 = await (await getWeek("2026-12-28")).json();
    expect(week17).toEqual({ ok: true, data: [] });
  });

  it("单双周与起止周:单周课程第 2 周不出现、第 3 周出现", async () => {
    const userId = await makeUser("b");
    signIn(userId);
    await postJson(
      API_ROUTES.timetableCourses,
      manualInput({
        title: "物理",
        startWeek: 1,
        endWeek: 9,
        weekParity: "odd",
      }),
    );

    const week2 = await (await getWeek("2026-09-14")).json();
    expect(week2.data).toEqual([]);
    const week3 = await (await getWeek("2026-09-21")).json();
    expect(week3.data).toHaveLength(1);
    expect(week3.data[0].date).toBe("2026-09-23");
  });

  it("账号隔离:他人不可读、不可改、不可删(404 且数据不变)", async () => {
    const owner = await makeUser("owner");
    const other = await makeUser("other");
    signIn(owner);
    await postJson(API_ROUTES.timetableCourses, manualInput());
    const [row] = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, owner));

    signIn(other);
    expect((await (await getWeek(FIRST_MONDAY)).json()).data).toEqual([]);
    const putRes = await putJson(row.id, {
      title: "篡改",
      content: null,
      startTime: "09:00",
      endTime: "10:00",
    });
    expect(putRes.status).toBe(404);
    const delRes = await deleteRequest(row.id);
    expect(delRes.status).toBe(404);

    const [still] = await db
      .select()
      .from(timetableCourse)
      .where(
        and(eq(timetableCourse.id, row.id), eq(timetableCourse.userId, owner)),
      );
    expect(still.title).toBe("高等数学");
  });
});

describe("整门更新与整门删除", () => {
  it("PUT 修改事项/时间 → 多周次查询同步反映,周几与周次不变", async () => {
    const userId = await makeUser("c");
    signIn(userId);
    await postJson(API_ROUTES.timetableCourses, manualInput());
    const [row] = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, userId));

    const res = await putJson(row.id, {
      title: "高数(改)",
      content: "场地:C303",
      startTime: "09:00",
      endTime: "10:40",
    });
    expect(res.status).toBe(200);

    const week10 = await (await getWeek("2026-11-09")).json();
    expect(week10.data).toHaveLength(1);
    expect(week10.data[0]).toMatchObject({
      courseId: row.id,
      date: "2026-11-11",
      title: "高数(改)",
      content: "场地:C303",
      startTime: "2026-11-11T09:00",
      endTime: "2026-11-11T10:40",
    });
  });

  it("DELETE → 全部周次查询为空,记录消失", async () => {
    const userId = await makeUser("d");
    signIn(userId);
    await postJson(API_ROUTES.timetableCourses, manualInput());
    const [row] = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, userId));

    const res = await deleteRequest(row.id);
    expect(res.status).toBe(200);

    expect((await (await getWeek(FIRST_MONDAY)).json()).data).toEqual([]);
    const remaining = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, userId));
    expect(remaining).toEqual([]);
  });
});

describe("PDF 上传导入", () => {
  it("合法 PDF → 生成课程并立即可查询;再次上传同一份再生成一份(不去重)", async () => {
    const userId = await makeUser("pdf");
    signIn(userId);
    extractMock.mockResolvedValue(validPages());

    const payload = { firstWeekMonday: FIRST_MONDAY, dataUrl: pdfDataUrl() };
    expect((await uploadJson(payload)).status).toBe(200);
    expect((await uploadJson(payload)).status).toBe(200);

    const rows = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, userId));
    expect(rows).toHaveLength(4);

    const week1 = await (await getWeek(FIRST_MONDAY)).json();
    expect(week1.data).toHaveLength(4);
    const titles = week1.data
      .map((item: { title: string }) => item.title)
      .sort();
    expect(titles).toEqual(["英语", "英语", "高等数学", "高等数学"]);
  });

  it("无法识别/提取失败 → 400 字段级错误且不产生任何写入", async () => {
    const userId = await makeUser("bad");
    signIn(userId);
    extractMock.mockRejectedValue(new Error("corrupted pdf"));

    const res = await uploadJson({
      firstWeekMonday: FIRST_MONDAY,
      dataUrl: pdfDataUrl(),
    });
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
    const rows = await db
      .select()
      .from(timetableCourse)
      .where(eq(timetableCourse.userId, userId));
    expect(rows).toEqual([]);
  });
});
