/**
 * 会话装配与引导配置接口测试:会话创建的模型装配分派(用户级角色取
 * 职位绑定)、新建会话的开头提示词装配执行;引导配置管理端点(PUT)的
 * 交叉校验。route handler 以 Request 直调,PG 真依赖不桩接;框架侧
 * (python 服务)以 vi.mock 桩接。
 * 预期运行结果全红(装配分派与引导服务为骨架占位),等待实现落地。
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentSessionMock,
  chatCreateSessionMock,
  runOpeningPromptMock,
  agentClientMocks,
} = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  chatCreateSessionMock: vi.fn(),
  runOpeningPromptMock: vi.fn(),
  agentClientMocks: {
    adminListAgents: vi.fn(),
  },
}));

vi.mock("@/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/ai/agent-client", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/ai/agent-client")>();
  return {
    ...original,
    chatCreateSession: chatCreateSessionMock,
    adminListAgents: agentClientMocks.adminListAgents,
  };
});

vi.mock("@/services/agent-guidance/service", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@/services/agent-guidance/service")>();
  return {
    ...original,
    runOpeningPrompt: runOpeningPromptMock,
  };
});

import { POST } from "@/app/api/chat/sessions/route";
import { PUT as PUT_GUIDANCE } from "@/app/api/admin/agents/[id]/guidance/route";
import { PUT as PUT_POSITION_MODEL_CONFIG } from "@/app/api/admin/positions/[id]/model-config/route";
import {
  API_ROUTES,
  apiAdminAgentGuidance,
  apiAdminPositionModelConfig,
} from "@/app/api/routes";
import type { AuthSession } from "@/auth/queries";
import { API_ERROR } from "@/common/error";
import { db } from "@/common/db";
import { ADMIN_ROLE } from "@/validation/admin";

const ORIGIN = "http://localhost";
const USER_ID_PREFIX = "t27s";

const POSITION_ID = "00000000-0000-0000-0000-000000000001";
const AGENT_ID = "agent-session-1";

function uniqueUserId(tag: string): string {
  return `${USER_ID_PREFIX}-${tag}-${crypto.randomUUID().slice(0, 6)}`;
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

afterAll(async () => {
  // 清理本文件造数(按造号前缀;骨架期无落库产物,保留兜底清理)
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  chatCreateSessionMock.mockReset();
  runOpeningPromptMock.mockReset();
  agentClientMocks.adminListAgents.mockReset();
});

describe("会话创建装配(POST /api/chat/sessions)", () => {
  it("目标为平台级角色且无模型绑定时归一模型未配置", async () => {
    const userId = uniqueUserId("nomodel");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId, "user"));
    const response = await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId: AGENT_ID }),
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: "AI_MODEL_MISSING" });
    expect(runOpeningPromptMock).not.toHaveBeenCalled();
  });

  it("创建成功后执行开头提示词装配(开关启用的角色)", async () => {
    // TODO 断言预留:chatCreateSession 桩接成功 → runOpeningPrompt 以
    // (agentId, 新会话 id, cookie) 被调用;响应回执新会话 id
    const userId = uniqueUserId("opening");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId, "user"));
    chatCreateSessionMock.mockResolvedValue({ id: "session-new-1" });
    await POST(
      jsonRequest(API_ROUTES.chatSessions, "POST", { agentId: AGENT_ID }),
    );
  });
});

describe("引导配置端点(PUT /api/admin/agents/[id]/guidance)", () => {
  it("非管理员归一禁止访问", async () => {
    getCurrentSessionMock.mockResolvedValue(
      sessionFor(uniqueUserId("plainuser"), "user"),
    );
    const response = await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(AGENT_ID), "PUT", {
        proactiveOnboarding: true,
        openingPrompt: "开场引导",
      }),
      { params: Promise.resolve({ id: AGENT_ID }) },
    );
    const payload = (await response.json()) as { ok: boolean; error: string };
    expect(payload).toEqual({ ok: false, error: API_ERROR.FORBIDDEN });
  });

  it("开关启用而开头提示词缺失时归一输入无效", async () => {
    const userId = uniqueUserId("admin");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId, ADMIN_ROLE));
    const response = await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(AGENT_ID), "PUT", {
        proactiveOnboarding: true,
      }),
      { params: Promise.resolve({ id: AGENT_ID }) },
    );
    const payload = (await response.json()) as {
      ok: boolean;
      error: string;
      fieldErrors: Record<string, unknown>;
    };
    expect(payload.ok).toBe(false);
    expect(payload.error).toBe(API_ERROR.INVALID_INPUT);
  });

  it("agent 存在且配置合法时设置成功,重复设置无二次效果", async () => {
    // TODO 断言预留:adminListAgents 桩接含目标 agent → 响应成功;
    // 裸读 agent_guidance_config 行为字面值;重复提交行不变
    const userId = uniqueUserId("admin2");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId, ADMIN_ROLE));
    agentClientMocks.adminListAgents.mockResolvedValue([
      {
        id: AGENT_ID,
        name: "管家",
        systemPrompt: "",
        createdAt: "",
        editable: true,
        chatConfig: {} as never,
      },
    ]);
    await PUT_GUIDANCE(
      jsonRequest(apiAdminAgentGuidance(AGENT_ID), "PUT", {
        proactiveOnboarding: true,
        openingPrompt: "开场引导",
      }),
      { params: Promise.resolve({ id: AGENT_ID }) },
    );
  });
});

describe("职位模型绑定端点(PUT /api/admin/positions/[id]/model-config)", () => {
  it("绑定不存在或模型配置缺失时按未找到归一", async () => {
    // TODO 断言预留:positionId 不存在 → NOT_FOUND
    const userId = uniqueUserId("admin3");
    getCurrentSessionMock.mockResolvedValue(sessionFor(userId, ADMIN_ROLE));
    await PUT_POSITION_MODEL_CONFIG(
      jsonRequest(apiAdminPositionModelConfig(POSITION_ID), "PUT", {
        modelConfigId: "00000000-0000-0000-0000-00000000ffff",
      }),
      { params: Promise.resolve({ id: POSITION_ID }) },
    );
  });
});
