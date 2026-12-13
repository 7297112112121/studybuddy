/**
 * 日程删除确认链路 route 壳单元测试(src/app/api/calendar/confirm-delete
 * 与 /api/internal/calendar/confirm-requests):直调 route handler,证
 * handler 与确认 service 的接线(入参透传、userId 绑定)与守卫;Redis
 * 真值归接口轨(全桩相邻下一层)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, confirmMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  confirmMocks: {
    createConfirmRequest: vi.fn(),
    markConfirmConfirmed: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({ getCurrentSession: getCurrentSessionMock }));
vi.mock("@/feature/calendar/application/usecases/confirm", () => confirmMocks);
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import { POST as confirmDeletePOST } from "@/app/api/calendar/confirm-delete/route";
import { POST as confirmRequestPOST } from "@/app/api/internal/calendar/confirm-requests/route";
import { API_ROUTES } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const SERVICE_TOKEN = "unit-service-token";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  confirmMocks.createConfirmRequest.mockReset();
  confirmMocks.markConfirmConfirmed.mockReset();
  process.env.AGENT_SERVICE_TOKEN = SERVICE_TOKEN;
  const session: AuthSession = {
    user: {
      id: "user-1",
      name: "学生甲",
      username: "student1",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: "user-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
});

function jsonRequest(
  path: string,
  body: unknown,
  headers?: Record<string, string>,
): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("POST /api/calendar/confirm-delete(标记段,S-03②)", () => {
  it("接线:当前用户 id 与 requestId 透传标记 service,成功回执 confirmed", async () => {
    confirmMocks.markConfirmConfirmed.mockResolvedValue(undefined);

    const response = await confirmDeletePOST(
      jsonRequest(API_ROUTES.calendarConfirmDelete, { requestId: "req-1" }),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({ ok: true, data: { confirmed: true } });
    expect(confirmMocks.markConfirmConfirmed).toHaveBeenCalledWith(
      "user-1",
      "req-1",
    );
  });

  it("畸形请求体:归一输入无效而非抛出", async () => {
    const response = await confirmDeletePOST(
      new Request(`${ORIGIN}${API_ROUTES.calendarConfirmDelete}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "not-json",
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    expect(confirmMocks.markConfirmConfirmed).not.toHaveBeenCalled();
  });
});

describe("POST /api/internal/calendar/confirm-requests(创建段,S-03①)", () => {
  it("无服务令牌 → 拒约 UNAUTHORIZED", async () => {
    const response = await confirmRequestPOST(
      jsonRequest(API_ROUTES.internalCalendarConfirmRequests, {
        entryId: "entry-1",
        userId: "user-1",
      }),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.UNAUTHORIZED);
    expect(confirmMocks.createConfirmRequest).not.toHaveBeenCalled();
  });

  it("接线:entryId 与 userId 透传创建 service,成功回执卡片载荷", async () => {
    confirmMocks.createConfirmRequest.mockResolvedValue({
      requestId: "req-1",
      entryId: "entry-1",
      title: "周会",
    });

    const response = await confirmRequestPOST(
      jsonRequest(
        API_ROUTES.internalCalendarConfirmRequests,
        { entryId: "entry-1", userId: "user-1" },
        { "x-service-token": SERVICE_TOKEN },
      ),
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      data: { requestId: "req-1", entryId: "entry-1", title: "周会" },
    });
    expect(confirmMocks.createConfirmRequest).toHaveBeenCalledWith(
      "user-1",
      "entry-1",
    );
  });
});
