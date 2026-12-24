/**
 * 课表课程端点族 route 壳单元测试(AXY-63 场景 T-15~T-22):
 * 直调 route handler,证会话守卫、契约校验(参数校验分支)、userId 透传与
 * 业务层字段级错误透传;业务与 DB 归 service/endpoint 轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, queryMocks, serviceMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  queryMocks: { listTimetableOccurrences: vi.fn() },
  serviceMocks: {
    createTimetableCourse: vi.fn(),
    updateTimetableCourse: vi.fn(),
    deleteTimetableCourse: vi.fn(),
    importTimetableCoursesFromPdf: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock(
  "@/feature/calendar/application/usecases/timetable-queries",
  () => queryMocks,
);
vi.mock(
  "@/feature/calendar/application/usecases/timetable-service",
  () => serviceMocks,
);

import { DELETE, PUT } from "@/app/api/calendar/timetable-courses/[id]/route";
import { GET, POST } from "@/app/api/calendar/timetable-courses/route";
import { POST as uploadPOST } from "@/app/api/calendar/timetable-courses/upload/route";
import { API_ERROR, ApiError } from "@/config/error";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { TimetableOccurrenceView } from "@/feature/calendar/validation";
import { API_ROUTES, apiTimetableCourse } from "@/config/routes";

const ORIGIN = "http://localhost";
const TEST_SECRET = "integration-test-secret-0123456789abcdef";
const FIRST_MONDAY = "2026-09-07";

function signIn(userId = "user-1"): void {
  const session: AuthSession = {
    user: { id: userId, name: "学生", username: "stu", role: "user" },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function pdfDataUrl(extra = "1.4"): string {
  const bytes = new TextEncoder().encode(`%PDF-${extra}`);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:application/pdf;base64,${btoa(binary)}`;
}

function jsonRequest(path: string, method: string, body?: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const manualInput = {
  title: "高等数学",
  content: "场地:A101 教师:张三",
  weekday: 3,
  startTime: "08:00",
  endTime: "09:40",
  startWeek: 1,
  endWeek: 16,
  weekParity: "all" as const,
  firstWeekMonday: FIRST_MONDAY,
};

const updateInput = {
  title: "高数",
  content: "场地:B203",
  startTime: "09:00",
  endTime: "10:40",
};

const occurrence: TimetableOccurrenceView = {
  id: "c1:2026-09-09",
  courseId: "c1",
  date: "2026-09-09",
  title: "高等数学",
  content: null,
  startTime: "2026-09-09T08:00",
  endTime: "2026-09-09T09:40",
};

beforeEach(() => {
  process.env.AGENT_SERVICE_TOKEN = TEST_SECRET;
  getCurrentSessionMock.mockReset();
  queryMocks.listTimetableOccurrences.mockReset();
  serviceMocks.createTimetableCourse.mockReset();
  serviceMocks.updateTimetableCourse.mockReset();
  serviceMocks.deleteTimetableCourse.mockReset();
  serviceMocks.importTimetableCoursesFromPdf.mockReset();
  signIn();
});

describe("GET /api/calendar/timetable-courses", () => {
  it("合法 week → 透传 userId 与 week,返回课程日程集合", async () => {
    queryMocks.listTimetableOccurrences.mockResolvedValue([occurrence]);

    const response = await GET(
      new Request(
        `${ORIGIN}${API_ROUTES.timetableCourses}?week=${FIRST_MONDAY}`,
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: [occurrence] });
    expect(queryMocks.listTimetableOccurrences).toHaveBeenCalledWith(
      "user-1",
      FIRST_MONDAY,
    );
  });

  it("未登录 → 401 UNAUTHORIZED,不调用用例", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await GET(
      new Request(
        `${ORIGIN}${API_ROUTES.timetableCourses}?week=${FIRST_MONDAY}`,
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(401);
    expect(body).toEqual({ ok: false, error: API_ERROR.UNAUTHORIZED });
    expect(queryMocks.listTimetableOccurrences).not.toHaveBeenCalled();
  });

  it("week 非周一锚点 → 400 INVALID_INPUT 字段级错误,不调用用例", async () => {
    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.timetableCourses}?week=2026-09-08`),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { week: expect.any(String) },
    });
    expect(queryMocks.listTimetableOccurrences).not.toHaveBeenCalled();
  });
});

describe("POST /api/calendar/timetable-courses(手动创建)", () => {
  it("合法课程 → 透传 userId 与入参,成功回执", async () => {
    serviceMocks.createTimetableCourse.mockResolvedValue(undefined);

    const response = await POST(
      jsonRequest(API_ROUTES.timetableCourses, "POST", manualInput),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(serviceMocks.createTimetableCourse).toHaveBeenCalledWith(
      "user-1",
      manualInput,
    );
  });

  it("校验分支:结束不晚于开始 / 起止周颠倒 / 周几越界 / 周次越界 / 第 1 周周一非周一 → 字段级错误且不写", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ ...manualInput, endTime: "08:00" }, "endTime"],
      [{ ...manualInput, startWeek: 5, endWeek: 3 }, "endWeek"],
      [{ ...manualInput, weekday: 8 }, "weekday"],
      [{ ...manualInput, endWeek: 31 }, "endWeek"],
      [{ ...manualInput, firstWeekMonday: "2026-09-08" }, "firstWeekMonday"],
      [{ ...manualInput, title: "" }, "title"],
    ];

    for (const [payload, field] of cases) {
      const response = await POST(
        jsonRequest(API_ROUTES.timetableCourses, "POST", payload),
      );
      const body = await response.json();
      expect(response.status).toBe(400);
      expect(body.ok).toBe(false);
      expect(body.error).toBe(API_ERROR.INVALID_INPUT);
      expect(body.fieldErrors[field]).toEqual(expect.any(String));
    }
    expect(serviceMocks.createTimetableCourse).not.toHaveBeenCalled();
  });

  it("未登录 → 401 UNAUTHORIZED,不写", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await POST(
      jsonRequest(API_ROUTES.timetableCourses, "POST", manualInput),
    );
    expect(response.status).toBe(401);
    expect(serviceMocks.createTimetableCourse).not.toHaveBeenCalled();
  });
});

describe("POST /api/calendar/timetable-courses/upload(PDF 上传)", () => {
  it("合法 PDF data URL + 第 1 周周一 → 透传 userId 与入参,成功直接生成", async () => {
    serviceMocks.importTimetableCoursesFromPdf.mockResolvedValue(undefined);
    const payload = {
      firstWeekMonday: FIRST_MONDAY,
      dataUrl: pdfDataUrl(),
    };

    const response = await uploadPOST(
      jsonRequest(API_ROUTES.timetableCoursesUpload, "POST", payload),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(serviceMocks.importTimetableCoursesFromPdf).toHaveBeenCalledWith(
      "user-1",
      payload,
    );
  });

  it("非 PDF data URL / 缺少文件 / 第 1 周周一非法 → 字段级错误且不写", async () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ firstWeekMonday: FIRST_MONDAY, dataUrl: "" }, "dataUrl"],
      [
        {
          firstWeekMonday: FIRST_MONDAY,
          dataUrl: "data:text/plain;base64,aGk=",
        },
        "dataUrl",
      ],
      [
        {
          firstWeekMonday: FIRST_MONDAY,
          dataUrl: "data:application/pdf;base64,aGk=",
        },
        "dataUrl",
      ],
      [
        {
          firstWeekMonday: FIRST_MONDAY,
          dataUrl: `data:application/pdf;base64,${Buffer.from(
            new Uint8Array([
              0x25,
              0x50,
              0x44,
              0x46,
              0x2d,
              ...new Uint8Array(5 * 1024 * 1024),
            ]),
          ).toString("base64")}`,
        },
        "dataUrl",
      ],
      [
        { firstWeekMonday: "2026-09-08", dataUrl: pdfDataUrl() },
        "firstWeekMonday",
      ],
    ];

    for (const [payload, field] of cases) {
      const response = await uploadPOST(
        jsonRequest(API_ROUTES.timetableCoursesUpload, "POST", payload),
      );
      const body = await response.json();
      expect(response.status).toBe(400);
      expect(body.error).toBe(API_ERROR.INVALID_INPUT);
      expect(body.fieldErrors[field]).toEqual(expect.any(String));
    }
    expect(serviceMocks.importTimetableCoursesFromPdf).not.toHaveBeenCalled();
  });

  it("业务层无法识别 PDF → 400 INVALID_INPUT 字段级错误定位 dataUrl(弹窗就地提示)", async () => {
    serviceMocks.importTimetableCoursesFromPdf.mockRejectedValue(
      new ApiError(API_ERROR.INVALID_INPUT, {
        dataUrl: "calendar.error.pdfUnrecognized",
      }),
    );

    const response = await uploadPOST(
      jsonRequest(API_ROUTES.timetableCoursesUpload, "POST", {
        firstWeekMonday: FIRST_MONDAY,
        dataUrl: pdfDataUrl(),
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { dataUrl: "calendar.error.pdfUnrecognized" },
    });
  });

  it("未登录 → 401 UNAUTHORIZED,不写", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const response = await uploadPOST(
      jsonRequest(API_ROUTES.timetableCoursesUpload, "POST", {
        firstWeekMonday: FIRST_MONDAY,
        dataUrl: pdfDataUrl(),
      }),
    );
    expect(response.status).toBe(401);
    expect(serviceMocks.importTimetableCoursesFromPdf).not.toHaveBeenCalled();
  });
});

describe("PUT/DELETE /api/calendar/timetable-courses/[id](整门改删)", () => {
  const context = { params: Promise.resolve({ id: "course-1" }) };

  it("PUT 合法 → 透传 userId/id/更新入参", async () => {
    serviceMocks.updateTimetableCourse.mockResolvedValue(undefined);

    const response = await PUT(
      jsonRequest(apiTimetableCourse("course-1"), "PUT", updateInput),
      context,
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true });
    expect(serviceMocks.updateTimetableCourse).toHaveBeenCalledWith(
      "user-1",
      "course-1",
      updateInput,
    );
  });

  it("PUT 时间不合法 → 400 INVALID_INPUT 字段级错误,不写", async () => {
    const response = await PUT(
      jsonRequest(apiTimetableCourse("course-1"), "PUT", {
        ...updateInput,
        endTime: "09:00",
      }),
      context,
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.fieldErrors.endTime).toEqual(expect.any(String));
    expect(serviceMocks.updateTimetableCourse).not.toHaveBeenCalled();
  });

  it("PUT 目标不存在/非本人 → 404 NOT_FOUND", async () => {
    serviceMocks.updateTimetableCourse.mockRejectedValue(
      new ApiError(API_ERROR.NOT_FOUND),
    );

    const response = await PUT(
      jsonRequest(apiTimetableCourse("missing"), "PUT", updateInput),
      { params: Promise.resolve({ id: "missing" }) },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
  });

  it("DELETE 合法 → 透传 userId/id,成功回执", async () => {
    serviceMocks.deleteTimetableCourse.mockResolvedValue(undefined);

    const response = await DELETE(
      jsonRequest(apiTimetableCourse("course-1"), "DELETE"),
      context,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(serviceMocks.deleteTimetableCourse).toHaveBeenCalledWith(
      "user-1",
      "course-1",
    );
  });

  it("DELETE 目标不存在/非本人 → 404 NOT_FOUND", async () => {
    serviceMocks.deleteTimetableCourse.mockRejectedValue(
      new ApiError(API_ERROR.NOT_FOUND),
    );

    const response = await DELETE(
      jsonRequest(apiTimetableCourse("missing"), "DELETE"),
      { params: Promise.resolve({ id: "missing" }) },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
  });

  it("PUT/DELETE 未登录 → 401 UNAUTHORIZED,不写", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const putResponse = await PUT(
      jsonRequest(apiTimetableCourse("course-1"), "PUT", updateInput),
      context,
    );
    const deleteResponse = await DELETE(
      jsonRequest(apiTimetableCourse("course-1"), "DELETE"),
      context,
    );
    expect(putResponse.status).toBe(401);
    expect(deleteResponse.status).toBe(401);
    expect(serviceMocks.updateTimetableCourse).not.toHaveBeenCalled();
    expect(serviceMocks.deleteTimetableCourse).not.toHaveBeenCalled();
  });
});
