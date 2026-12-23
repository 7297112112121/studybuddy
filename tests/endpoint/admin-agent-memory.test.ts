/**
 * AXY-57 管理端 agent 长期记忆开关接口测试：PATCH 持久化到
 * agent_publish_state.memory_enabled、GET 合并回显、预定义实例锁定关闭。
 * 真依赖直连 Postgres；python 下游（admin-client）与会话读取桩接。
 * 预期运行结果：新行为用例红（route/服务骨架占位），等待实现落地。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, agentClientMocks, bindingMocks } = vi.hoisted(
  () => ({
    getCurrentSessionMock: vi.fn(),
    agentClientMocks: {
      adminListAgents: vi.fn(),
      adminUpdateAgent: vi.fn(),
    },
    bindingMocks: {
      upsertAgentModelBinding: vi.fn(),
    },
  }),
);

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

vi.mock(
  "@/feature/model-config/application/usecases/service",
  () => bindingMocks,
);

import { GET } from "@/app/api/admin/agents/route";
import { PATCH } from "@/app/api/admin/agents/[id]/route";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import { db } from "@/config/db";
import { agentPublishState, presetAgentRegistry } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const AGENT_PREFIX = "agt-t57-";
const PRESET_PREFIX = "preset-t57-";

afterAll(async () => {
  await db
    .delete(presetAgentRegistry)
    .where(like(presetAgentRegistry.id, `${PRESET_PREFIX}%`));
  await db
    .delete(agentPublishState)
    .where(like(agentPublishState.agentId, `${AGENT_PREFIX}%`));
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  agentClientMocks.adminListAgents.mockReset();
  agentClientMocks.adminUpdateAgent.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
  const session: AuthSession = {
    user: {
      id: "admin-1",
      name: "管理员",
      username: "admin",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: "admin-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
});

function uniqueAgentId(tag: string): string {
  return `${AGENT_PREFIX}${tag}-${crypto.randomUUID().slice(0, 8)}`;
}

function patchRequest(agentId: string, body: unknown): Request {
  return new Request(`${ORIGIN}${apiAdminAgent(agentId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function context(agentId: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: agentId }) };
}

const VALID_CHAT_CONFIG = {
  contextConfig: {
    triggerRatio: 0.8,
    reserveRatio: 0.1,
    contextBufferRatio: 0.2,
    compressionPrompt: "压缩模板",
    summaryTemplate: "摘要模板",
    summarySchema: { type: "object" },
    toolResultLimit: 50000,
    compressionFallbackToTruncation: true,
    compressionToolEnabled: false,
    maxImageNum: 5,
  },
  reactConfig: {
    maxIters: 50,
    structuredOutputGraceIters: 5,
    stopOnReject: false,
    interruptionMessage: "中断回复",
    interruptionRaiseCancelledError: false,
  },
  inviteConfig: { invitable: false, inviteDescription: null },
};

function agentSummary(agentId: string): AdminAgentSummary {
  return {
    id: agentId,
    name: "记忆开关角色",
    systemPrompt: "提示词",
    createdAt: "2026-12-20T10:00:00",
    editable: true,
    chatConfig: VALID_CHAT_CONFIG,
  };
}

async function seedPublishState(
  agentId: string,
  memoryEnabled: boolean,
): Promise<void> {
  await db.insert(agentPublishState).values({
    agentId,
    published: false,
    memoryEnabled,
  });
}

async function readMemoryEnabled(agentId: string): Promise<boolean> {
  const rows = await db
    .select({ memoryEnabled: agentPublishState.memoryEnabled })
    .from(agentPublishState)
    .where(eq(agentPublishState.agentId, agentId));
  return rows[0]?.memoryEnabled ?? false;
}

describe("PATCH /api/admin/agents/[id] 记忆开关落库", () => {
  it("开启记忆开关持久化为 true 并回传 memoryEnabled", async () => {
    const agentId = uniqueAgentId("on");
    await seedPublishState(agentId, false);
    agentClientMocks.adminUpdateAgent.mockResolvedValue(agentSummary(agentId));

    const response = await PATCH(
      patchRequest(agentId, {
        name: "记忆开关角色",
        modelConfigId: "cfg-1",
        memoryEnabled: true,
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.memoryEnabled).toBe(true);
    expect(await readMemoryEnabled(agentId)).toBe(true);
  });

  it("关闭记忆开关持久化为 false", async () => {
    const agentId = uniqueAgentId("off");
    await seedPublishState(agentId, true);
    agentClientMocks.adminUpdateAgent.mockResolvedValue(agentSummary(agentId));

    const response = await PATCH(
      patchRequest(agentId, {
        name: "记忆开关角色",
        modelConfigId: "cfg-1",
        memoryEnabled: false,
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.memoryEnabled).toBe(false);
    expect(await readMemoryEnabled(agentId)).toBe(false);
  });

  it("未提交 memoryEnabled 时既有开关值保持不变", async () => {
    const agentId = uniqueAgentId("keep");
    await seedPublishState(agentId, true);
    agentClientMocks.adminUpdateAgent.mockResolvedValue(agentSummary(agentId));

    const response = await PATCH(
      patchRequest(agentId, { name: "改名", modelConfigId: "cfg-1" }),
      context(agentId),
    );

    expect((await response.json()).ok).toBe(true);
    expect(await readMemoryEnabled(agentId)).toBe(true);
  });

  it("预定义实例整表单更新放行且记忆开关落库(AXY-65)", async () => {
    const agentId = uniqueAgentId("preset");
    await seedPublishState(agentId, false);
    agentClientMocks.adminUpdateAgent.mockResolvedValue(agentSummary(agentId));
    await db.insert(presetAgentRegistry).values({
      id: `${PRESET_PREFIX}${crypto.randomUUID().slice(0, 8)}`,
      presetId: `${PRESET_PREFIX}${crypto.randomUUID().slice(0, 8)}`,
      userId: "admin-1",
      agentId,
    });

    const response = await PATCH(
      patchRequest(agentId, {
        name: "预置角色",
        modelConfigId: "cfg-1",
        memoryEnabled: true,
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.memoryEnabled).toBe(true);
    expect(agentClientMocks.adminUpdateAgent).toHaveBeenCalled();
    expect(await readMemoryEnabled(agentId)).toBe(true);
  });
});

describe("GET /api/admin/agents 记忆开关合并回显", () => {
  it("普通 agent 与预定义实例均回显持久值，缺行 false(AXY-65)", async () => {
    const enabledId = uniqueAgentId("get-on");
    const disabledId = uniqueAgentId("get-off");
    const missingId = uniqueAgentId("get-missing");
    const presetId = uniqueAgentId("get-preset");
    await seedPublishState(enabledId, true);
    await seedPublishState(disabledId, false);
    await seedPublishState(presetId, true);
    await db.insert(presetAgentRegistry).values({
      id: `${PRESET_PREFIX}${crypto.randomUUID().slice(0, 8)}`,
      presetId: `${PRESET_PREFIX}${crypto.randomUUID().slice(0, 8)}`,
      userId: "admin-1",
      agentId: presetId,
    });
    agentClientMocks.adminListAgents.mockResolvedValue([
      agentSummary(enabledId),
      agentSummary(disabledId),
      agentSummary(missingId),
      agentSummary(presetId),
    ]);

    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.adminAgents}`),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    const byId = new Map<string, boolean>(
      body.data.map((agent: { id: string; memoryEnabled: boolean }) => [
        agent.id,
        agent.memoryEnabled,
      ]),
    );
    expect(byId.get(enabledId)).toBe(true);
    expect(byId.get(disabledId)).toBe(false);
    expect(byId.get(missingId)).toBe(false);
    expect(byId.get(presetId)).toBe(true);
  });
});
