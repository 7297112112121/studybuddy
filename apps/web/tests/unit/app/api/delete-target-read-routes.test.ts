/**
 * 删除目标只读端点 route 壳单元测试(AXY-67 T-11):
 * GET /api/calendar/entries/[id] 与 GET /api/plans/[id] 接线与会话作用域
 * 透传;未找到/非本人由用例归一 NOT_FOUND(404)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, calendarMocks, planMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  calendarMocks: {
    getCalendarEntry: vi.fn(),
    deleteEntry: vi.fn(),
    updateEntry: vi.fn(),
  },
  planMocks: {
    getPlan: vi.fn(),
    deletePlan: vi.fn(),
    renamePlan: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("@/feature/calendar/application/usecases/queries", () => ({
  getCalendarEntry: calendarMocks.getCalendarEntry,
}));
vi.mock("@/feature/calendar/application/usecases/service", () => ({
  deleteEntry: calendarMocks.deleteEntry,
  updateEntry: calendarMocks.updateEntry,
}));
vi.mock("@/feature/plan/application/usecases/service", () => ({
  getPlan: planMocks.getPlan,
  deletePlan: planMocks.deletePlan,
  renamePlan: planMocks.renamePlan,
}));

import { GET as getCalendarEntryRoute } from "@/app/api/calendar/entries/[id]/route";
import { GET as getPlanRoute } from "@/app/api/plans/[id]/route";
import { API_ERROR, ApiError } from "@/config/error";

const SESSION = {
  user: { id: "u-1", name: "学生甲", username: "stu1", role: "STUDENT" },
  session: { id: "s1", userId: "u-1", expiresAt: new Date() },
};

beforeEach(() => {
  getCurrentSessionMock.mockReset().mockResolvedValue(SESSION);
  calendarMocks.getCalendarEntry.mockReset();
  planMocks.getPlan.mockReset();
});

describe("GET /api/calendar/entries/[id](删除目标只读)", () => {
  it("接线:透传会话用户与条目 id,输出条目视图", async () => {
    calendarMocks.getCalendarEntry.mockResolvedValue({
      id: "entry-1",
      date: "2026-12-20",
      title: "周会",
      content: null,
      startTime: null,
      endTime: null,
    });

    const response = await getCalendarEntryRoute(
      new Request("http://localhost/api/calendar/entries/entry-1"),
      { params: Promise.resolve({ id: "entry-1" }) },
    );

    expect(calendarMocks.getCalendarEntry).toHaveBeenCalledWith(
      "u-1",
      "entry-1",
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      ok: boolean;
      data: { id: string; title: string };
    };
    expect(payload.ok).toBe(true);
    expect(payload.data).toMatchObject({ id: "entry-1", title: "周会" });
  });

  it("不存在或非本人:NOT_FOUND 归一 404", async () => {
    calendarMocks.getCalendarEntry.mockRejectedValue(
      new ApiError(API_ERROR.NOT_FOUND),
    );

    const response = await getCalendarEntryRoute(
      new Request("http://localhost/api/calendar/entries/missing"),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
  });
});

describe("GET /api/plans/[id](删除目标只读)", () => {
  it("接线:透传会话用户与计划 id,输出计划视图", async () => {
    planMocks.getPlan.mockResolvedValue({ id: "plan-1", name: "三周复习计划" });

    const response = await getPlanRoute(
      new Request("http://localhost/api/plans/plan-1"),
      { params: Promise.resolve({ id: "plan-1" }) },
    );

    expect(planMocks.getPlan).toHaveBeenCalledWith("u-1", "plan-1");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      ok: true,
      data: { id: "plan-1", name: "三周复习计划" },
    });
  });

  it("不存在或非本人:NOT_FOUND 归一 404", async () => {
    planMocks.getPlan.mockRejectedValue(new ApiError(API_ERROR.NOT_FOUND));

    const response = await getPlanRoute(
      new Request("http://localhost/api/plans/missing"),
      { params: Promise.resolve({ id: "missing" }) },
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: API_ERROR.NOT_FOUND,
    });
  });
});
