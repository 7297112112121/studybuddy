/**
 * 系统预定义配置更新判定与覆盖接口测试(AXY-66):直接调用 route handler
 * (Request → Response)。真依赖直连 Postgres(来源登记表);python 下游
 * (agent-client)、绑定写与记忆开关写桩接;日志桩接 pino 以核验 EV-01
 * 审计载荷。场景 S-01/S-02/S-06/S-11/S-12。
 */
import { like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const {
  getCurrentSessionMock,
  agentClientMocks,
  bindingMocks,
  publishMocks,
  infoMock,
} = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    adminListAgents: vi.fn(),
    adminUpdateAgent: vi.fn(),
  },
  bindingMocks: {
    upsertAgentModelBinding: vi.fn(),
  },
  publishMocks: {
    initAgentPublishState: vi.fn(),
    setAgentMemoryEnabled: vi.fn(),
  },
  infoMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

vi.mock(
  "@/feature/model-config/application/usecases/service",
  () => bindingMocks,
);

vi.mock("@/feature/agent-publish/application/usecases/service", () => ({
  initAgentPublishState: publishMocks.initAgentPublishState,
  setAgentMemoryEnabled: publishMocks.setAgentMemoryEnabled,
}));

vi.mock("@/config/logger", () => ({
  logger: { info: infoMock, error: vi.fn(), warn: vi.fn() },
}));

import { GET } from "@/app/api/admin/agents/route";
import { PATCH } from "@/app/api/admin/agents/[id]/route";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";
import { PRESET_AGENTS } from "@/config/preset-agents";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import type { AgentChatConfigView } from "@/feature/admin/validation";
import { db } from "@/config/db";
import { presetAgentRegistry } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const REGISTRY_PREFIX = "preset-t66-";
const AGENT_PREFIX = "agt-t66-";
const ADMIN_ID = "admin-t66";
const OTHER_ADMIN_ID = "admin-t66-other";

const VALID_CHAT_CONFIG: AgentChatConfigView = {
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

function helperDefinition() {
  const definition = PRESET_AGENTS.find(
    (entry) => entry.presetId === "helper-agent",
  );
  if (!definition) {
    throw new Error("夹具缺失 helper-agent 定义");
  }
  return definition;
}

function uniqueAgentId(tag: string): string {
  return `${AGENT_PREFIX}${tag}-${crypto.randomUUID().slice(0, 8)}`;
}

function agentSummary(
  agentId: string,
  overrides: Partial<AdminAgentSummary> = {},
): AdminAgentSummary {
  return {
    id: agentId,
    name: "示例预定义实例",
    systemPrompt: "示例提示词",
    createdAt: "2026-12-20T10:00:00",
    editable: true,
    chatConfig: VALID_CHAT_CONFIG,
    ...overrides,
  };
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

async function seedRegistryRow(
  agentId: string,
  presetId: string,
  userId = ADMIN_ID,
): Promise<void> {
  await db.insert(presetAgentRegistry).values({
    id: `${REGISTRY_PREFIX}${crypto.randomUUID().slice(0, 8)}`,
    presetId,
    userId,
    agentId,
  });
}

beforeEach(async () => {
  getCurrentSessionMock.mockReset();
  agentClientMocks.adminListAgents.mockReset();
  agentClientMocks.adminUpdateAgent.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
  publishMocks.initAgentPublishState.mockReset();
  publishMocks.setAgentMemoryEnabled.mockReset();
  infoMock.mockReset();
  await db
    .delete(presetAgentRegistry)
    .where(like(presetAgentRegistry.id, `${REGISTRY_PREFIX}%`));
  const session: AuthSession = {
    user: {
      id: ADMIN_ID,
      name: "管理员",
      username: "admin",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: ADMIN_ID, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
});

afterAll(async () => {
  await db
    .delete(presetAgentRegistry)
    .where(like(presetAgentRegistry.id, `${REGISTRY_PREFIX}%`));
  await db.$client.end();
});

describe("GET /api/admin/agents 更新判定合并", () => {
  it("预定义实例按定义显式提供字段判定:一致 false、不一致 true、定义缺失 false、普通 false", async () => {
    const definition = helperDefinition();
    const consistentId = uniqueAgentId("consistent");
    const inconsistentId = uniqueAgentId("inconsistent");
    const removedId = uniqueAgentId("removed");
    const normalId = uniqueAgentId("normal");
    await seedRegistryRow(consistentId, "helper-agent");
    await seedRegistryRow(inconsistentId, "helper-agent", OTHER_ADMIN_ID);
    await seedRegistryRow(removedId, "removed-agent");

    agentClientMocks.adminListAgents.mockResolvedValue([
      agentSummary(consistentId, {
        name: definition.name,
        systemPrompt: definition.systemPrompt ?? "",
        chatConfig: definition.chatConfig ?? VALID_CHAT_CONFIG,
      }),
      agentSummary(inconsistentId, {
        name: definition.name,
        systemPrompt: "管理员改过的提示词",
        chatConfig: definition.chatConfig ?? VALID_CHAT_CONFIG,
      }),
      agentSummary(removedId, {
        name: "已移除预定义实例",
        systemPrompt: "任意",
      }),
      agentSummary(normalId, {
        name: "普通实例",
        systemPrompt: "任意",
      }),
    ]);

    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.adminAgents}`),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    const byId = new Map(
      (body.data as Array<{ id: string; presetUpdateAvailable?: boolean }>).map(
        (agent) => [agent.id, agent],
      ),
    );
    expect(byId.get(consistentId)?.presetUpdateAvailable).toBe(false);
    expect(byId.get(inconsistentId)?.presetUpdateAvailable).toBe(true);
    expect(byId.get(removedId)?.presetUpdateAvailable).toBe(false);
    expect(byId.get(normalId)?.presetUpdateAvailable).toBe(false);
  });
});

describe("PATCH /api/admin/agents/[id] 覆盖回执与审计", () => {
  it("覆盖后回执重算 presetUpdateAvailable=false,审计日志含 presetId 与字段键不含正文", async () => {
    const definition = helperDefinition();
    const agentId = uniqueAgentId("overwrite");
    await seedRegistryRow(agentId, "helper-agent");
    agentClientMocks.adminUpdateAgent.mockResolvedValue(
      agentSummary(agentId, {
        name: definition.name,
        systemPrompt: definition.systemPrompt ?? "",
        chatConfig: definition.chatConfig ?? VALID_CHAT_CONFIG,
      }),
    );

    const response = await PATCH(
      patchRequest(agentId, {
        name: definition.name,
        ...(definition.systemPrompt !== undefined
          ? { systemPrompt: definition.systemPrompt }
          : {}),
        modelConfigId: "cfg-1",
        memoryEnabled: true,
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.isPreset).toBe(true);
    expect(body.data.presetUpdateAvailable).toBe(false);
    const auditCall = infoMock.mock.calls.find(
      ([payload]) =>
        typeof payload === "object" &&
        payload !== null &&
        (payload as { agentId?: string }).agentId === agentId,
    );
    expect(auditCall?.[0]).toEqual(
      expect.objectContaining({
        agentId,
        operatorId: ADMIN_ID,
        presetId: "helper-agent",
        changedFields: expect.arrayContaining(["name"]),
      }),
    );
    expect(JSON.stringify(auditCall)).not.toContain(
      definition.systemPrompt ?? "非空定义提示词占位",
    );
  });

  it("管理员手动保存为与定义不同的配置时回执 presetUpdateAvailable=true", async () => {
    const definition = helperDefinition();
    const agentId = uniqueAgentId("manual");
    await seedRegistryRow(agentId, "helper-agent");
    agentClientMocks.adminUpdateAgent.mockResolvedValue(
      agentSummary(agentId, {
        name: "管理员改过的名称",
        systemPrompt: definition.systemPrompt ?? "",
        chatConfig: definition.chatConfig ?? VALID_CHAT_CONFIG,
      }),
    );

    const response = await PATCH(
      patchRequest(agentId, {
        name: "管理员改过的名称",
        modelConfigId: "cfg-1",
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.presetUpdateAvailable).toBe(true);
  });

  it("定义条目缺失时保存照常成功且回执 presetUpdateAvailable=false、不报错", async () => {
    const agentId = uniqueAgentId("missing");
    await seedRegistryRow(agentId, "removed-agent");
    agentClientMocks.adminUpdateAgent.mockResolvedValue(
      agentSummary(agentId, { name: "已移除预定义实例" }),
    );

    const response = await PATCH(
      patchRequest(agentId, {
        name: "已移除预定义实例",
        modelConfigId: "cfg-1",
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.presetUpdateAvailable).toBe(false);
  });
});
