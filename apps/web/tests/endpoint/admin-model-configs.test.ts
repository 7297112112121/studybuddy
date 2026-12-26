/**
 * /api/admin/model-configs 门控与入参复验接口测试:直接调用 route handler
 * (Request → Response)。业务编排不在真依赖范围(model_config 行落
 * Next 主库,密钥写链出网框架端点),整文件桩接模型配置服务层——本文件
 * 只证权限面与入参复验不触达业务,以及错误码折算透传;编排与落库映射
 * 归单元轨实现期。getCurrentSession 依赖请求上下文,以 vi.mock 桩接
 * (逐例重置)。契约切面(权限/复验)已随骨架落地,预期首跑呈混合基线:
 * 权限与复验用例绿,编排依赖用例红,等待业务实现落地。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, serviceMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  serviceMocks: {
    listModelConfigs: vi.fn(),
    createModelConfig: vi.fn(),
    updateModelConfig: vi.fn(),
    deleteModelConfig: vi.fn(),
    adminListCredentialTypes: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock(
  "@/feature/model-config/application/usecases/queries",
  () => serviceMocks,
);
vi.mock(
  "@/feature/model-config/application/usecases/service",
  () => serviceMocks,
);
vi.mock("@/share/ai/agent-client", () => serviceMocks);

import { AI_ERROR } from "@/share/ai/error";
import { ApiError, API_ERROR } from "@/config/error";
import { DELETE, PATCH } from "@/app/api/admin/model-configs/[id]/route";
import { GET, POST } from "@/app/api/admin/model-configs/route";
import { GET as credentialTypesGET } from "@/app/api/admin/credential-types/route";
import { API_ROUTES, apiAdminModelConfig } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import {
  MODEL_CONFIG_BASE_URL_MAX,
  MODEL_CONFIG_MODEL_MAX,
  MODEL_CONFIG_NAME_MAX,
} from "@/feature/model-config/validation";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import type { ModelConfigView } from "@/feature/model-config/validation";

const ORIGIN = "http://localhost";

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
  return new Request(`${ORIGIN}${API_ROUTES.adminModelConfigs}`);
}

function postRequest(body: unknown): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminModelConfigs}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function patchRequest(configId: string, body: unknown): Request {
  return new Request(`${ORIGIN}${apiAdminModelConfig(configId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function deleteRequest(configId: string): Request {
  return new Request(`${ORIGIN}${apiAdminModelConfig(configId)}`, {
    method: "DELETE",
  });
}

function context(configId: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: configId }) };
}

const VIEW: ModelConfigView = {
  id: "cfg-1",
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  credentialId: "cred-1",
  baseUrl: null,
  contextLimit: null,
  createdAt: "2026-12-07T10:00:00",
  updatedAt: "2026-12-07T10:00:00",
};

const VALID_CREATE = {
  name: "deepseek-主力",
  providerType: "deepseek_credential",
  model: "deepseek-chat",
  apiKey: "sk-test",
};

async function errorBodies(requests: Promise<Response>[]): Promise<string[]> {
  const responses = await Promise.all(requests);
  return Promise.all(
    responses.map(async (response) => (await response.json()).error),
  );
}

describe("admin model-configs 权限门", () => {
  it("无会话时各方法归一未授权(UNAUTHORIZED)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const bodies = await errorBodies([
      GET(getRequest()),
      POST(postRequest(VALID_CREATE)),
      PATCH(patchRequest("cfg-1", { name: "n" }), context("cfg-1")),
      DELETE(deleteRequest("cfg-1"), context("cfg-1")),
    ]);
    expect(bodies).toEqual([
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
    ]);
  });

  it("普通角色会话各方法归一禁止访问(FORBIDDEN)且不触达业务", async () => {
    signInAs("user");
    const bodies = await errorBodies([
      GET(getRequest()),
      POST(postRequest(VALID_CREATE)),
      PATCH(patchRequest("cfg-1", { name: "n" }), context("cfg-1")),
      DELETE(deleteRequest("cfg-1"), context("cfg-1")),
    ]);
    expect(bodies).toEqual([
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
    ]);
    expect(serviceMocks.createModelConfig).not.toHaveBeenCalled();
    expect(serviceMocks.updateModelConfig).not.toHaveBeenCalled();
    expect(serviceMocks.deleteModelConfig).not.toHaveBeenCalled();
  });

  it("凭据类型清单端点同受管理员门控", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const response = await credentialTypesGET(
      new Request(`${ORIGIN}${API_ROUTES.adminCredentialTypes}`),
    );
    const body = await response.json();
    expect(body.error).toBe(API_ERROR.UNAUTHORIZED);
    expect(serviceMocks.adminListCredentialTypes).not.toHaveBeenCalled();
  });
});

describe("admin model-configs 入参复验", () => {
  it("创建名称为空归一输入无效并携带字段错误", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(postRequest({ ...VALID_CREATE, name: "" }));
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { name: "admin.error.modelNameRequired" },
    });
    expect(serviceMocks.createModelConfig).not.toHaveBeenCalled();
  });

  it("创建名称超上限归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        ...VALID_CREATE,
        name: "甲".repeat(MODEL_CONFIG_NAME_MAX + 1),
      }),
    );
    const body = await response.json();
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
  });

  it("创建供应商类型为空归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({ ...VALID_CREATE, providerType: "" }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { providerType: "admin.error.providerTypeRequired" },
    });
  });

  it("创建模型名为空归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(postRequest({ ...VALID_CREATE, model: "" }));
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { model: "admin.error.modelRequired" },
    });
  });

  it("创建模型名超上限归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postRequest({
        ...VALID_CREATE,
        model: "m".repeat(MODEL_CONFIG_MODEL_MAX + 1),
      }),
    );
    const body = await response.json();
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
  });

  it("创建 apiKey 为空归一输入无效(创建必须给密钥)", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(postRequest({ ...VALID_CREATE, apiKey: "" }));
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { apiKey: "admin.error.apiKeyRequired" },
    });
  });

  it("更新 baseUrl 超上限归一输入无效", async () => {
    signInAs(ADMIN_ROLE);
    const response = await PATCH(
      patchRequest("cfg-1", {
        baseUrl: "https://" + "a".repeat(MODEL_CONFIG_BASE_URL_MAX),
      }),
      context("cfg-1"),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { baseUrl: "admin.error.baseUrlTooLong" },
    });
    expect(serviceMocks.updateModelConfig).not.toHaveBeenCalled();
  });
});

describe("admin model-configs 编排透传与错误折算", () => {
  it("创建合法入参透传服务层(含 cookie)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.createModelConfig.mockResolvedValue(VIEW);

    const response = await POST(postRequest(VALID_CREATE));
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: VIEW });
    expect(serviceMocks.createModelConfig).toHaveBeenCalledWith(
      VALID_CREATE,
      expect.anything(),
      expect.anything(),
    );
  });

  it("更新合法入参经动态段透传服务层", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateModelConfig.mockResolvedValue(VIEW);

    const response = await PATCH(
      patchRequest("cfg-1", { model: "deepseek-reasoner" }),
      context("cfg-1"),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(serviceMocks.updateModelConfig).toHaveBeenCalledWith(
      "cfg-1",
      { model: "deepseek-reasoner" },
      expect.anything(),
    );
  });

  it("更新不存在配置折算缺失码(NOT_FOUND)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.updateModelConfig.mockRejectedValue(
      new ApiError(API_ERROR.NOT_FOUND),
    );

    const response = await PATCH(
      patchRequest("cfg-x", { name: "n" }),
      context("cfg-x"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });

  it("删除被绑定配置折算 AI 域占用码(MODEL_CONFIG_IN_USE)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.deleteModelConfig.mockRejectedValue(
      new ApiError(AI_ERROR.MODEL_CONFIG_IN_USE),
    );

    const response = await DELETE(deleteRequest("cfg-1"), context("cfg-1"));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.MODEL_CONFIG_IN_USE });
  });

  it("下游异常归一保存失败(SAVE_FAILED)", async () => {
    signInAs(ADMIN_ROLE);
    serviceMocks.createModelConfig.mockRejectedValue(
      new Error("agent-service 响应状态 500"),
    );

    const response = await POST(postRequest(VALID_CREATE));
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.SAVE_FAILED });
  });
});
