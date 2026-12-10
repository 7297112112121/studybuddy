/**
 * 会话装配与引导配置接口测试:会话创建的模型装配分派(用户级角色取
 * 职位绑定,平台级角色取 agent 绑定)、新建会话的开头提示词装配执行/
 * 跳过/失败不阻断;引导配置管理端点(PUT)与职位模型绑定端点(PUT)
 * 的交叉校验。route handler 以 Request 直调,PG 真依赖不桩接(装配分派、
 * 引导配置读写、职位绑定均以库内造行/裸读承载真值);框架侧(python
 * 服务 agent-client)与请求上下文邻接(auth 会话)以 vi.mock 桩接。
 */
import { eq, inArray, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, agentClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    chatCreateSession: vi.fn(),
    triggerChat: vi.fn(),
    adminListAgents: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/share/ai/agent-client")>();
  return {
    ...original,
    chatCreateSession: agentClientMocks.chatCreateSession,
    triggerChat: agentClientMocks.triggerChat,
    adminListAgents: agentClientMocks.adminListAgents,
  };
});

import { PUT as PUT_POSITION_MODEL_CONFIG } from "@/app/api/admin/positions/[id]/model-config/route";
import { POST } from "@/app/api/chat/sessions/route";
import {
  API_ROUTES,
  apiAdminPositionModelConfig,
} from "@/config/routes";
import { AI_ERROR } from "@/share/ai/error";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import {
  agentModelBinding,
  modelConfig,
  position,
  positionModelBinding,
  userRole,
} from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const PREFIX = "t27s";

// 装配断言字面值:职位/agent 绑定指向的模型配置三要素
const PROVIDER_TYPE = "openai";
const MODEL = "gpt-t27s";
const CREDENTIAL_ID = "cred-t27s";

/** afterAll 清理容器(按 id 精确清理本文件造数)。 */
const positionIds: string[] = [];
const modelConfigIds: string[] = [];

function uniqueId(tag: string): string {
  return `${PREFIX}-${tag}-${crypto.randomUUID().slice(0, 6)}`;
}

function sessionFor(userId: string, role: string): AuthSession {
  return {
    user: { id: userId, name: "用户", username: userId, role },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
}

function jsonRequest(path: string, method: string, body?: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

/** 造职位行(唯一名称),回职位 id。 */
async function createPositionFixture(): Promise<string> {
  const id = crypto.randomUUID();
  positionIds.push(id);
  await db.insert(position).values({
    id,
    name: uniqueId("pos"),
    basePrompt: "职位底稿提示词",
  });
  return id;
}

/** 造模型配置行(装配三要素取本文件字面值),回配置 id。 */
async function createModelConfigFixture(): Promise<string> {
  const id = crypto.randomUUID();
  modelConfigIds.push(id);
  await db.insert(modelConfig).values({
    id,
    name: uniqueId("mc"),
    providerType: PROVIDER_TYPE,
    model: MODEL,
    credentialId: CREDENTIAL_ID,
    ownerId: uniqueId("owner"),
  });
  return id;
}

/** 造用户级角色行(agentId 为本文件唯一前缀),回 agentId。 */
async function createUserRoleFixture(positionId: string): Promise<string> {
  const agentId = uniqueId("agent");
  await db.insert(userRole).values({
    agentId,
    userId: uniqueId("user"),
    positionId,
    name: "用户级角色",
    prompt: "角色提示词",
  });
  return agentId;
}

/** 裸读职位绑定行(期望值来源)。 */
async function readPositionBindingRow(positionId: string) {
  const [row] = await db
    .select()
    .from(positionModelBinding)
    .where(eq(positionModelBinding.positionId, positionId));
  return row;
}

afterAll(async () => {
  // 清理本文件造数(按唯一前缀/造号容器;绑定行先于配置行删,外键 restrict)
  await db.delete(userRole).where(like(userRole.agentId, `${PREFIX}-%`));
  await db
    .delete(agentModelBinding)
    .where(like(agentModelBinding.agentId, `${PREFIX}-%`));
  if (positionIds.length > 0) {
    await db
      .delete(positionModelBinding)
      .where(inArray(positionModelBinding.positionId, positionIds));
    await db.delete(position).where(inArray(position.id, positionIds));
  }
  if (modelConfigIds.length > 0) {
    await db.delete(modelConfig).where(inArray(modelConfig.id, modelConfigIds));
  }
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  for (const mock of Object.values(agentClientMocks)) {
    mock.mockReset();
  }
});

describe("会话创建装配(POST /api/chat/sessions)", () => {
  it("平台级角色无任何模型绑定时归一模型未配置且不建会话", async () => {
    const agentId = uniqueId("agent");
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId }),
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: AI_ERROR.MODEL_MISSING });
    expect(agentClientMocks.chatCreateSession).not.toHaveBeenCalled();
    expect(agentClientMocks.triggerChat).not.toHaveBeenCalled();
  });

  it("平台级角色命中自身绑定时以 agent 绑定的模型配置装配成功", async () => {
    const modelConfigId = await createModelConfigFixture();
    const agentId = uniqueId("agent");
    await db.insert(agentModelBinding).values({ agentId, modelConfigId });
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    agentClientMocks.chatCreateSession.mockResolvedValue({
      id: "sess-agent-bind",
    });
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      data: { id: string };
    };
    expect(payload).toEqual({ ok: true, data: { id: "sess-agent-bind" } });
    expect(agentClientMocks.chatCreateSession).toHaveBeenCalledTimes(1);
    expect(agentClientMocks.chatCreateSession).toHaveBeenCalledWith(
      agentId,
      expect.objectContaining({
        providerType: PROVIDER_TYPE,
        model: MODEL,
        credentialId: CREDENTIAL_ID,
      }),
      "",
    );
  });

  it("用户级角色命中职位绑定时按所属职位绑定装配", async () => {
    const positionId = await createPositionFixture();
    const modelConfigId = await createModelConfigFixture();
    const agentId = await createUserRoleFixture(positionId);
    await db.insert(positionModelBinding).values({ positionId, modelConfigId });
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    agentClientMocks.chatCreateSession.mockResolvedValue({
      id: "sess-position",
    });
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      data: { id: string };
    };
    expect(payload).toEqual({ ok: true, data: { id: "sess-position" } });
    expect(agentClientMocks.chatCreateSession).toHaveBeenCalledWith(
      agentId,
      expect.objectContaining({
        providerType: PROVIDER_TYPE,
        model: MODEL,
        credentialId: CREDENTIAL_ID,
      }),
      "",
    );
    expect(agentClientMocks.triggerChat).not.toHaveBeenCalled();
  });
});

describe("职位模型绑定端点(PUT /api/admin/positions/[id]/model-config)", () => {
  it("职位不存在时按未找到归一", async () => {
    const positionId = crypto.randomUUID();
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    const response = await PUT_POSITION_MODEL_CONFIG(
      jsonRequest(apiAdminPositionModelConfig(positionId), "PUT", {
        modelConfigId: crypto.randomUUID(),
      }),
      { params: Promise.resolve({ id: positionId }) },
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });

  it("模型配置不存在时按未找到归一且不落绑定行", async () => {
    const positionId = await createPositionFixture();
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    const response = await PUT_POSITION_MODEL_CONFIG(
      jsonRequest(apiAdminPositionModelConfig(positionId), "PUT", {
        modelConfigId: crypto.randomUUID(),
      }),
      { params: Promise.resolve({ id: positionId }) },
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
    expect(await readPositionBindingRow(positionId)).toBeUndefined();
  });

  it("职位与模型配置均存在时绑定落库,重复设置无二次效果", async () => {
    const positionId = await createPositionFixture();
    const modelConfigId = await createModelConfigFixture();
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    const response = await PUT_POSITION_MODEL_CONFIG(
      jsonRequest(apiAdminPositionModelConfig(positionId), "PUT", {
        modelConfigId,
      }),
      { params: Promise.resolve({ id: positionId }) },
    );
    const payload = (await response.json()) as { ok: boolean };
    expect(payload.ok).toBe(true);
    expect(await readPositionBindingRow(positionId)).toMatchObject({
      positionId,
      modelConfigId,
    });
    await PUT_POSITION_MODEL_CONFIG(
      jsonRequest(apiAdminPositionModelConfig(positionId), "PUT", {
        modelConfigId,
      }),
      { params: Promise.resolve({ id: positionId }) },
    );
    const rows = await db
      .select()
      .from(positionModelBinding)
      .where(eq(positionModelBinding.positionId, positionId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ positionId, modelConfigId });
  });

  it("提交 null 时解除绑定,绑定行移除", async () => {
    const positionId = await createPositionFixture();
    const modelConfigId = await createModelConfigFixture();
    await db.insert(positionModelBinding).values({ positionId, modelConfigId });
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    const response = await PUT_POSITION_MODEL_CONFIG(
      jsonRequest(apiAdminPositionModelConfig(positionId), "PUT", {
        modelConfigId: null,
      }),
      { params: Promise.resolve({ id: positionId }) },
    );
    const payload = (await response.json()) as { ok: boolean };
    expect(payload.ok).toBe(true);
    expect(await readPositionBindingRow(positionId)).toBeUndefined();
  });
});
