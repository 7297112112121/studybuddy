/**
 * /api/admin/agents/[id]/publish 端点直调 + 落库真值接口测试:发布状态
 * 落 Next 库(真依赖直连),python 下游不在真依赖范围(agent 记录落
 * studybuddy_agent 独立库),整文件桩接 @/share/ai/agent-client;会话读取以
 * vi.mock 桩接(逐例重置)。隔离靠唯一 agent id 造号,afterAll 清理。
 * 预期运行结果全红(发布服务为骨架占位),等待实现落地。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, agentClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    adminListAgents: vi.fn(),
    listAgents: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

import { PUT } from "@/app/api/admin/agents/[id]/publish/route";
import { apiAdminAgentPublish } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import {
  agentModelBinding,
  agentPublishState,
  modelConfig,
} from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const AGENT_PREFIX = "agt-t26-";

const MODEL_PREFIX = "cfg-t26-";

afterAll(async () => {
  // 清理本文件造数(按 agentId/配置名前缀,含历史红跑残留;禁全表删)
  await db
    .delete(agentModelBinding)
    .where(like(agentModelBinding.agentId, `${AGENT_PREFIX}%`));
  await db
    .delete(agentPublishState)
    .where(like(agentPublishState.agentId, `${AGENT_PREFIX}%`));
  await db
    .delete(modelConfig)
    .where(like(modelConfig.name, `${MODEL_PREFIX}%`));
  await db.$client.end();
});

/** BR-4 发布前置造数:绑定行须挂真实模型配置行(FK restrict)。 */
async function seedBinding(agentId: string): Promise<void> {
  const configId = crypto.randomUUID();
  await db.insert(modelConfig).values({
    id: configId,
    name: `${MODEL_PREFIX}${agentId}`,
    providerType: "openai",
    model: "e2e-fake-model",
    credentialId: "cred-unused",
    ownerId: "admin-1",
  });
  await db
    .insert(agentModelBinding)
    .values({ agentId, modelConfigId: configId });
}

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

function uniqueAgentId(tag: string): string {
  return `${AGENT_PREFIX}${tag}-${crypto.randomUUID().slice(0, 8)}`;
}

function putRequest(agentId: string, published: boolean): Request {
  return new Request(`${ORIGIN}${apiAdminAgentPublish(agentId)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ published }),
  });
}

function context(agentId: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id: agentId }) };
}

/** python 管理端清单桩:回含目标 agent 的摘要(chatConfig 形状与存在性判定无关)。 */
function stubExistingAgent(agentId: string): void {
  agentClientMocks.adminListAgents.mockResolvedValue([
    {
      id: agentId,
      name: "目标角色",
      systemPrompt: "",
      createdAt: "2026-12-09T10:00:00",
      editable: true,
      chatConfig: {} as AdminAgentSummary["chatConfig"],
    },
  ]);
}

async function readPublishRow(agentId: string) {
  const rows = await db
    .select()
    .from(agentPublishState)
    .where(eq(agentPublishState.agentId, agentId));
  return rows[0];
}

describe("发布/取消发布转换(基本流)", () => {
  it("发布写入目标发布态,库内行 published=true", async () => {
    const agentId = uniqueAgentId("pub");
    stubExistingAgent(agentId);
    await seedBinding(agentId);

    const response = await PUT(putRequest(agentId, true), context(agentId));

    expect((await response.json()).ok).toBe(true);
    const row = await readPublishRow(agentId);
    expect(row.published).toBe(true);
  });

  it("取消发布回写 false,库内行 published=false", async () => {
    const agentId = uniqueAgentId("unpub");
    stubExistingAgent(agentId);
    await seedBinding(agentId);
    await PUT(putRequest(agentId, true), context(agentId));

    const response = await PUT(putRequest(agentId, false), context(agentId));

    expect((await response.json()).ok).toBe(true);
    const row = await readPublishRow(agentId);
    expect(row.published).toBe(false);
  });

  it("重复发布同值幂等无效果(仍单行,状态不变)", async () => {
    const agentId = uniqueAgentId("idem");
    stubExistingAgent(agentId);
    await seedBinding(agentId);
    await PUT(putRequest(agentId, true), context(agentId));

    await PUT(putRequest(agentId, true), context(agentId));

    const rows = await db
      .select()
      .from(agentPublishState)
      .where(eq(agentPublishState.agentId, agentId));
    expect(rows).toHaveLength(1);
    expect(rows[0].published).toBe(true);
  });
});

describe("目标数据不存在与下游依赖", () => {
  it("发布不存在的 agent 归一缺失(AGENT_MISSING)且不落库", async () => {
    agentClientMocks.adminListAgents.mockResolvedValue([]);
    const agentId = uniqueAgentId("missing");

    const response = await PUT(putRequest(agentId, true), context(agentId));

    expect((await response.json()).error).toBe(AI_ERROR.AGENT_MISSING);
    expect(await readPublishRow(agentId)).toBeUndefined();
  });

  it("python 清单查询异常归一保存失败(SAVE_FAILED)", async () => {
    agentClientMocks.adminListAgents.mockRejectedValue(
      new Error("python 不可达"),
    );
    const agentId = uniqueAgentId("down");

    const response = await PUT(putRequest(agentId, true), context(agentId));

    expect((await response.json()).error).toBe(API_ERROR.SAVE_FAILED);
  });
});

describe("权限面", () => {
  it("无会话归一未授权(UNAUTHORIZED)且不落库", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const agentId = uniqueAgentId("anon");

    const response = await PUT(putRequest(agentId, true), context(agentId));

    expect((await response.json()).error).toBe(API_ERROR.UNAUTHORIZED);
    expect(await readPublishRow(agentId)).toBeUndefined();
  });

  it("普通角色归一禁止访问(FORBIDDEN)且不落库", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "u-1", name: "学生", username: "stu", role: "user" },
      session: { id: "s2", userId: "u-1", expiresAt: new Date() },
    } satisfies AuthSession);
    const agentId = uniqueAgentId("forbidden");

    const response = await PUT(putRequest(agentId, true), context(agentId));

    expect((await response.json()).error).toBe(API_ERROR.FORBIDDEN);
    expect(await readPublishRow(agentId)).toBeUndefined();
  });
});

describe("参数校验(边界)", () => {
  it.each([
    ["缺 published", {}],
    ["非布尔 published", { published: "true" }],
  ])("%s 归一输入无效(INVALID_INPUT)", async (_desc, payload) => {
    const agentId = uniqueAgentId("invalid");
    const request = new Request(`${ORIGIN}${apiAdminAgentPublish(agentId)}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });

    const response = await PUT(request, context(agentId));

    expect((await response.json()).error).toBe(API_ERROR.INVALID_INPUT);
  });
});

describe("并发(同 agent 并发转换)", () => {
  it("并发发布/取消与完成序无关:全数受理,终态行唯一且为提交值之一", async () => {
    const agentId = uniqueAgentId("race");
    await seedBinding(agentId);
    agentClientMocks.adminListAgents.mockResolvedValue([
      {
        id: agentId,
        name: "并发角色",
        systemPrompt: "",
        createdAt: "2026-12-09T10:00:00",
        editable: true,
        chatConfig: {} as AdminAgentSummary["chatConfig"],
      },
    ]);

    const responses = await Promise.all([
      PUT(putRequest(agentId, true), context(agentId)),
      PUT(putRequest(agentId, false), context(agentId)),
      PUT(putRequest(agentId, true), context(agentId)),
    ]);
    const bodies = await Promise.all(responses.map((r) => r.json()));

    expect(bodies.every((body) => body.ok === true)).toBe(true);
    const rows = await db
      .select()
      .from(agentPublishState)
      .where(eq(agentPublishState.agentId, agentId));
    expect(rows).toHaveLength(1);
    expect([true, false]).toContain(rows[0].published);
  });
});
