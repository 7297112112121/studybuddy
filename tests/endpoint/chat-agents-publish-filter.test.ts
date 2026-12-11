/**
 * /api/chat/agents 发布过滤端点直调 + 落库真值接口测试:用户侧角色列表
 * 的读取侧过滤(BR-04)——发布状态行落 Next 库(真依赖直连),python
 * agent 清单不在真依赖范围,桩接 @/share/ai/agent-client;会话读取以 vi.mock
 * 桩接(逐例重置)。隔离靠唯一 agent id 造号,afterAll 清理。
 * 预期运行结果全红(发布服务为骨架占位),等待实现落地。
 */
import { like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, agentClientMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  agentClientMocks: {
    listAgents: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

import { GET } from "@/app/api/chat/agents/route";
import { API_ROUTES } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/config/db";
import { agentPublishState } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const AGENT_PREFIX = "agt-t26f-";

afterAll(async () => {
  // 清理本文件造数(按 agentId 前缀,含历史红跑残留;禁全表删)
  await db
    .delete(agentPublishState)
    .where(like(agentPublishState.agentId, `${AGENT_PREFIX}%`));
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  agentClientMocks.listAgents.mockReset();
  const session: AuthSession = {
    user: {
      id: "u-1",
      name: "学生",
      username: "stu",
      role: ADMIN_ROLE,
    },
    session: { id: "s1", userId: "u-1", expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
});

function uniqueAgentId(tag: string): string {
  return `${AGENT_PREFIX}${tag}-${crypto.randomUUID().slice(0, 8)}`;
}

function listRequest(): Request {
  return new Request(`${ORIGIN}${API_ROUTES.chatAgents}`);
}

async function upsertPublishRow(agentId: string, published: boolean) {
  await db
    .insert(agentPublishState)
    .values({ agentId, published })
    .onConflictDoUpdate({
      target: agentPublishState.agentId,
      set: { published },
    });
}

/** python 清单桩:入参 agent 摘要全集。 */
function stubAgentList(ids: string[]) {
  agentClientMocks.listAgents.mockResolvedValue(
    ids.map((id) => ({
      id,
      name: `角色-${id}`,
      createdAt: "2026-12-09T10:00:00",
    })),
  );
}

async function visibleAgentIds(): Promise<string[]> {
  const response = await GET(listRequest());
  const body = await response.json();
  expect(body.ok).toBe(true);
  return body.data.map((agent: { id: string }) => agent.id);
}

describe("读取侧发布过滤(基本流)", () => {
  it("未发布(行存在且 false)的 agent 不出现在用户 agent 列表", async () => {
    const unpublished = uniqueAgentId("unpub");
    const published = uniqueAgentId("pub");
    stubAgentList([unpublished, published]);
    await upsertPublishRow(unpublished, false);
    await upsertPublishRow(published, true);

    const visible = await visibleAgentIds();

    expect(visible).toContain(published);
    expect(visible).not.toContain(unpublished);
  });

  it("发布后重新打开角色列表即呈现(读时一致)", async () => {
    const agentId = uniqueAgentId("turn");
    stubAgentList([agentId]);
    await upsertPublishRow(agentId, false);

    expect(await visibleAgentIds()).not.toContain(agentId);

    await upsertPublishRow(agentId, true);
    expect(await visibleAgentIds()).toContain(agentId);
  });

  it("取消发布后角色列表不再出现(既有对话不受影响,续聊归 E2E)", async () => {
    const agentId = uniqueAgentId("off");
    stubAgentList([agentId]);
    await upsertPublishRow(agentId, true);
    expect(await visibleAgentIds()).toContain(agentId);

    await upsertPublishRow(agentId, false);
    expect(await visibleAgentIds()).not.toContain(agentId);
  });

  it("缺行 agent 不出现在角色列表(AXY-31 语义反转:缺行按未发布,默认不可见)", async () => {
    const legacy = uniqueAgentId("legacy");
    stubAgentList([legacy]);

    const visible = await visibleAgentIds();

    expect(visible).not.toContain(legacy);
  });

  it("python 端无数据返回空列表", async () => {
    agentClientMocks.listAgents.mockResolvedValue([]);

    expect(await visibleAgentIds()).toEqual([]);
  });
});
