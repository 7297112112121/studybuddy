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

import { PUT as PUT_GUIDANCE } from "@/app/api/admin/agents/[id]/guidance/route";
import { PUT as PUT_POSITION_MODEL_CONFIG } from "@/app/api/admin/positions/[id]/model-config/route";
import { POST } from "@/app/api/chat/sessions/route";
import {
  API_ROUTES,
  apiAdminAgentGuidance,
  apiAdminPositionModelConfig,
} from "@/config/routes";
import { AI_ERROR } from "@/share/ai/error";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import {
  agentGuidanceConfig,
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

/** 造启用/关闭的引导配置行(库内造行承载引导行为真值)。 */
async function createGuidanceFixture(
  agentId: string,
  proactiveOnboarding: boolean,
): Promise<void> {
  await db.insert(agentGuidanceConfig).values({
    agentId,
    proactiveOnboarding,
    openingPrompt: proactiveOnboarding ? "开场引导提示词" : null,
  });
}

/** adminListAgents 桩的 agent 记录形(服务层只取 id 做存在性判定)。 */
function adminAgentRecord(agentId: string) {
  return {
    id: agentId,
    name: "管家",
    systemPrompt: "",
    createdAt: "",
    editable: true,
    chatConfig: {} as never,
  };
}

/** 裸读引导配置行(期望值来源)。 */
async function readGuidanceRow(agentId: string) {
  const [row] = await db
    .select()
    .from(agentGuidanceConfig)
    .where(eq(agentGuidanceConfig.agentId, agentId));
  return row;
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
    .delete(agentGuidanceConfig)
    .where(like(agentGuidanceConfig.agentId, `${PREFIX}-%`));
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
  // 清理骨架期红跑残留(本文件旧用例以固定 agentId 落下的引导配置行)
  await db
    .delete(agentGuidanceConfig)
    .where(eq(agentGuidanceConfig.agentId, "agent-session-1"));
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

  it("用户级角色命中职位绑定时按所属职位绑定装配且未配置引导静默跳过", async () => {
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

  it("引导配置启用时以开头提示词触发首轮对话且会话创建成功", async () => {
    const positionId = await createPositionFixture();
    const modelConfigId = await createModelConfigFixture();
    const agentId = await createUserRoleFixture(positionId);
    await db.insert(positionModelBinding).values({ positionId, modelConfigId });
    await createGuidanceFixture(agentId, true);
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    agentClientMocks.chatCreateSession.mockResolvedValue({
      id: "sess-opening",
    });
    agentClientMocks.triggerChat.mockResolvedValue({
      status: "started",
      sessionId: "sess-opening",
      queueItemId: null,
    });
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      data: { id: string };
    };
    expect(payload).toEqual({ ok: true, data: { id: "sess-opening" } });
    expect(agentClientMocks.triggerChat).toHaveBeenCalledTimes(1);
    expect(agentClientMocks.triggerChat).toHaveBeenCalledWith(
      {
        agentId,
        sessionId: "sess-opening",
        text: "开场引导提示词",
        senderName: "user",
      },
      "",
    );
  });

  it("开头提示词执行失败时留痕不阻断会话创建", async () => {
    const positionId = await createPositionFixture();
    const modelConfigId = await createModelConfigFixture();
    const agentId = await createUserRoleFixture(positionId);
    await db.insert(positionModelBinding).values({ positionId, modelConfigId });
    await createGuidanceFixture(agentId, true);
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    agentClientMocks.chatCreateSession.mockResolvedValue({
      id: "sess-fail",
    });
    agentClientMocks.triggerChat.mockRejectedValue(
      new Error("agent-service 不可达"),
    );
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      data: { id: string };
    };
    expect(payload).toEqual({ ok: true, data: { id: "sess-fail" } });
    expect(agentClientMocks.chatCreateSession).toHaveBeenCalledTimes(1);
    expect(agentClientMocks.triggerChat).toHaveBeenCalledTimes(1);
  });

  it("引导开关关闭时静默跳过首轮对话", async () => {
    const positionId = await createPositionFixture();
    const modelConfigId = await createModelConfigFixture();
    const agentId = await createUserRoleFixture(positionId);
    await db.insert(positionModelBinding).values({ positionId, modelConfigId });
    await createGuidanceFixture(agentId, false);
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    agentClientMocks.chatCreateSession.mockResolvedValue({
      id: "sess-off",
    });
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId }),
    );
    const payload = (await response.json()) as {
      ok: boolean;
      data: { id: string };
    };
    expect(payload).toEqual({ ok: true, data: { id: "sess-off" } });
    expect(agentClientMocks.triggerChat).not.toHaveBeenCalled();
  });
});

describe("引导配置端点(PUT /api/admin/agents/[id]/guidance)", () => {
  it("非管理员设置时归一禁止访问且不落库", async () => {
    const agentId = uniqueId("agent");
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("user"), "user"),
    );
    const response = await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", {
        proactiveOnboarding: true,
        openingPrompt: "开场引导",
      }),
      { params: Promise.resolve({ id: agentId }) },
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: API_ERROR.FORBIDDEN });
    expect(await readGuidanceRow(agentId)).toBeUndefined();
  });

  it("开关启用而开头提示词缺失时归一输入无效且不落库", async () => {
    const agentId = uniqueId("agent");
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    const response = await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", {
        proactiveOnboarding: true,
      }),
      { params: Promise.resolve({ id: agentId }) },
    );
    const payload = (await response.json()) as {
      ok: boolean;
      error: string;
      fieldErrors: Record<string, unknown>;
    };
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe(API_ERROR.INVALID_INPUT);
    expect(await readGuidanceRow(agentId)).toBeUndefined();
  });

  it("agent 存在且配置合法时设置落库,重复设置无二次效果", async () => {
    const agentId = uniqueId("agent");
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    agentClientMocks.adminListAgents.mockResolvedValue([
      adminAgentRecord(agentId),
    ]);
    const body = { proactiveOnboarding: true, openingPrompt: "开场引导" };
    const response = await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", body),
      { params: Promise.resolve({ id: agentId }) },
    );
    const payload = (await response.json()) as { ok: boolean };
    expect(payload.ok).toBe(true);
    expect(await readGuidanceRow(agentId)).toMatchObject({
      proactiveOnboarding: true,
      openingPrompt: "开场引导",
    });
    await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", body),
      { params: Promise.resolve({ id: agentId }) },
    );
    const rows = await db
      .select()
      .from(agentGuidanceConfig)
      .where(eq(agentGuidanceConfig.agentId, agentId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      proactiveOnboarding: true,
      openingPrompt: "开场引导",
    });
  });

  it("开关关闭时开头提示词一并置空", async () => {
    const agentId = uniqueId("agent");
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    agentClientMocks.adminListAgents.mockResolvedValue([
      adminAgentRecord(agentId),
    ]);
    await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", {
        proactiveOnboarding: true,
        openingPrompt: "开场引导",
      }),
      { params: Promise.resolve({ id: agentId }) },
    );
    await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", {
        proactiveOnboarding: false,
      }),
      { params: Promise.resolve({ id: agentId }) },
    );
    expect(await readGuidanceRow(agentId)).toMatchObject({
      proactiveOnboarding: false,
      openingPrompt: null,
    });
  });

  it("agent 不存在时归一角色缺失且不落库", async () => {
    const agentId = uniqueId("agent");
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueId("admin"), ADMIN_ROLE),
    );
    agentClientMocks.adminListAgents.mockResolvedValue([]);
    const response = await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(agentId), "PUT", {
        proactiveOnboarding: true,
        openingPrompt: "开场引导",
      }),
      { params: Promise.resolve({ id: agentId }) },
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: AI_ERROR.AGENT_MISSING });
    expect(await readGuidanceRow(agentId)).toBeUndefined();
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
