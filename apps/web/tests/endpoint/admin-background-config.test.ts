/**
 * /api/admin/background-config 门控与入参复验接口测试:直接调用 route
 * handler(Request → Response)。业务编排在设计期未实现,整文件桩接站点
 * 背景配置服务层——本文件只证权限面与入参复验不触达业务,以及错误码
 * 折算透传;编排与落库映射归真依赖文件(admin-background-config-real)。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。契约切面
 * (权限/复验)已随骨架落地,预期绿基线(同 admin-model-configs 先例)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, serviceMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  serviceMocks: {
    getSiteBackgroundConfig: vi.fn(),
    updateSiteBackgroundConfig: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock(
  "@/feature/site-background/application/usecases/queries",
  () => serviceMocks,
);
vi.mock(
  "@/feature/site-background/application/usecases/service",
  () => serviceMocks,
);

import { GET, PUT } from "@/app/api/admin/background-config/route";
import { API_ERROR } from "@/config/error";
import { API_ROUTES } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import type { SiteBackgroundConfigView } from "@/feature/site-background/validation";

const ORIGIN = "http://localhost";

const VIEW: SiteBackgroundConfigView = {
  candidate: "stars",
  animationEnabled: false,
  skin: "glass",
};

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  Object.values(serviceMocks).forEach((mock) => mock.mockReset());
});

/** 会话桩:按角色返回登录态(角色即权限判定的桩面)。 */
function signInAs(role: string): void {
  const session: AuthSession = {
    user: { id: "admin-1", name: "管理员", username: "admin", role },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function getRequest(): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminBackgroundConfig}`);
}

function putRequest(body: unknown): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminBackgroundConfig}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function errorBodies(requests: Promise<Response>[]): Promise<string[]> {
  const responses = await Promise.all(requests);
  return Promise.all(
    responses.map(async (response) => (await response.json()).error),
  );
}

describe("admin background-config 权限门", () => {
  it("无会话时读与写归一未授权(UNAUTHORIZED)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const bodies = await errorBodies([
      GET(getRequest()),
      PUT(putRequest(VIEW)),
    ]);
    expect(bodies).toEqual([API_ERROR.UNAUTHORIZED, API_ERROR.UNAUTHORIZED]);
  });

  it("普通角色会话读与写归一禁止访问(FORBIDDEN)且不触达业务", async () => {
    signInAs("user");
    const bodies = await errorBodies([
      GET(getRequest()),
      PUT(putRequest(VIEW)),
    ]);
    expect(bodies).toEqual([API_ERROR.FORBIDDEN, API_ERROR.FORBIDDEN]);
    expect(serviceMocks.getSiteBackgroundConfig).not.toHaveBeenCalled();
    expect(serviceMocks.updateSiteBackgroundConfig).not.toHaveBeenCalled();
  });
});

describe("admin background-config 入参复验", () => {
  it("候选值域外归一输入无效(INVALID_INPUT)且不触达业务", async () => {
    signInAs(ADMIN_ROLE);
    const bodies = await errorBodies([
      PUT(
        putRequest({
          candidate: "night",
          animationEnabled: true,
          skin: "glass",
        }),
      ),
    ]);
    expect(bodies).toEqual([API_ERROR.INVALID_INPUT]);
    expect(serviceMocks.updateSiteBackgroundConfig).not.toHaveBeenCalled();
  });

  it("界面风格值域外归一输入无效(INVALID_INPUT)且不触达业务", async () => {
    signInAs(ADMIN_ROLE);
    const bodies = await errorBodies([
      PUT(
        putRequest({
          candidate: "stars",
          animationEnabled: true,
          skin: "dark",
        }),
      ),
    ]);
    expect(bodies).toEqual([API_ERROR.INVALID_INPUT]);
    expect(serviceMocks.updateSiteBackgroundConfig).not.toHaveBeenCalled();
  });

  it("非 JSON 体归一输入无效(INVALID_INPUT)", async () => {
    signInAs(ADMIN_ROLE);
    const bodies = await errorBodies([PUT(putRequest("not-json"))]);
    expect(bodies).toEqual([API_ERROR.INVALID_INPUT]);
  });
});

describe("admin background-config 合法写接线", () => {
  it("合法输入透传服务层并回更新后视图", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateSiteBackgroundConfig.mockResolvedValue(VIEW);
    const response = await PUT(putRequest(VIEW));
    const body = await response.json();
    expect(body).toEqual({ ok: true, data: VIEW });
    expect(serviceMocks.updateSiteBackgroundConfig).toHaveBeenCalledWith(VIEW);
  });
});
