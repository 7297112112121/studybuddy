/**
 * /api/admin/agents/[id]/guidance 端点直调 + 落库真值接口测试:引导配置
 * 读(未配置归一 {false, null})与写(启用必带提示词、关闭置空、超长拒绝)
 * 真依赖直连 agent_guidance_config;python 下游不在真依赖范围,整文件桩接
 * @/share/ai/agent-client;会话读取以 vi.mock 桩接(逐例重置)。隔离靠唯一
 * agent id 造号,afterAll 清理。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, agentClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    adminListAgents: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

import { GET, PUT } from "@/app/api/admin/agents/[id]/guidance/route";
import { apiAdminAgentGuidance } from "@/app/api/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { agentGuidanceConfig } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import { OPENING_PROMPT_MAX } from "@/feature/agent-guidance/validation";

const ORIGIN = "http://localhost";
const AGENT_PREFIX = "agt-t27g-";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  agentClientMocks.adminListAgents.mockReset();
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

afterAll(async () => {
  // 清理本文件造数(按 agentId 前缀,含历史红跑残留;禁全表删)
  await db
    .delete(agentGuidanceConfig)
    .where(like(agentGuidanceConfig.agentId, `${AGENT_PREFIX}%`));
  await db.$client.end();
});

function uniqueAgentId(tag: string): string {
  return `${AGENT_PREFIX}${tag}-${crypto.randomUUID().slice(0, 8)}`;
}

function context(agentId: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: agentId }) };
}

function getRequest(agentId: string): Request {
  return new Request(`${ORIGIN}${apiAdminAgentGuidance(agentId)}`, {
    method: "GET",
  });
}

function putRequest(agentId: string, body: Record<string, unknown>): Request {
  return new Request(`${ORIGIN}${apiAdminAgentGuidance(agentId)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** python 管理端清单桩:回含目标 agent 的摘要(存在性判定用)。 */
function stubExistingAgent(agentId: string): void {
  agentClientMocks.adminListAgents.mockResolvedValue([
    {
      id: agentId,
      name: "目标角色",
      systemPrompt: "",
      createdAt: "2026-12-10T10:00:00",
      editable: true,
      chatConfig: {} as AdminAgentSummary["chatConfig"],
    },
  ]);
}

async function readGuidanceRow(agentId: string) {
  const [row] = await db
    .select()
    .from(agentGuidanceConfig)
    .where(eq(agentGuidanceConfig.agentId, agentId));
  return row;
}

describe("引导配置读端点(GET)", () => {
  it("未配置 agent 归一回 {proactiveOnboarding:false, openingPrompt:null}", async () => {
    const agentId = uniqueAgentId("read");

    const response = await GET(getRequest(agentId), context(agentId));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toEqual({
      proactiveOnboarding: false,
      openingPrompt: null,
    });
  });

  it("已配置 agent 回显库内配置真值", async () => {
    const agentId = uniqueAgentId("echo");
    await db.insert(agentGuidanceConfig).values({
      agentId,
      proactiveOnboarding: true,
      openingPrompt: "欢迎语示例",
    });

    const response = await GET(getRequest(agentId), context(agentId));
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data).toEqual({
      proactiveOnboarding: true,
      openingPrompt: "欢迎语示例",
    });
  });
});

describe("引导配置写端点(PUT)与读写回环", () => {
  it("启用 + 开头提示词落库真值,GET 回环一致", async () => {
    const agentId = uniqueAgentId("roundtrip");
    stubExistingAgent(agentId);

    const putResponse = await PUT(
      putRequest(agentId, {
        proactiveOnboarding: true,
        openingPrompt: "你好,想扮演哪个职位?",
      }),
      context(agentId),
    );
    expect((await putResponse.json()).ok).toBe(true);

    const row = await readGuidanceRow(agentId);
    expect(row.proactiveOnboarding).toBe(true);
    expect(row.openingPrompt).toBe("你好,想扮演哪个职位?");

    const getResponse = await GET(getRequest(agentId), context(agentId));
    expect((await getResponse.json()).data).toEqual({
      proactiveOnboarding: true,
      openingPrompt: "你好,想扮演哪个职位?",
    });
  });

  it("关闭开关置空开头提示词(库内 openingPrompt=null)", async () => {
    const agentId = uniqueAgentId("disable");
    stubExistingAgent(agentId);
    await db.insert(agentGuidanceConfig).values({
      agentId,
      proactiveOnboarding: true,
      openingPrompt: "旧欢迎语",
    });

    const response = await PUT(
      putRequest(agentId, { proactiveOnboarding: false }),
      context(agentId),
    );
    expect((await response.json()).ok).toBe(true);

    const row = await readGuidanceRow(agentId);
    expect(row.proactiveOnboarding).toBe(false);
    expect(row.openingPrompt).toBeNull();
  });

  it("启用而未填提示词被拒(启用即须有话可装配)", async () => {
    const agentId = uniqueAgentId("missing");
    stubExistingAgent(agentId);

    const response = await PUT(
      putRequest(agentId, { proactiveOnboarding: true }),
      context(agentId),
    );

    expect((await response.json()).ok).toBe(false);
    expect(await readGuidanceRow(agentId)).toBeUndefined();
  });

  it(`提示词超 ${OPENING_PROMPT_MAX} 字被拒`, async () => {
    const agentId = uniqueAgentId("toolong");
    stubExistingAgent(agentId);

    const response = await PUT(
      putRequest(agentId, {
        proactiveOnboarding: true,
        openingPrompt: "长".repeat(OPENING_PROMPT_MAX + 1),
      }),
      context(agentId),
    );

    expect((await response.json()).ok).toBe(false);
  });

  it("agent 不存在按缺失归一(AI_AGENT_MISSING)", async () => {
    const agentId = uniqueAgentId("absent");
    agentClientMocks.adminListAgents.mockResolvedValue([]);

    const response = await PUT(
      putRequest(agentId, {
        proactiveOnboarding: true,
        openingPrompt: "欢迎语",
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body.ok).toBe(false);
    expect(body.error).toBe(AI_ERROR.AGENT_MISSING);
  });
});
