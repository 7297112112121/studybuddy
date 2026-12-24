/**
 * /api/admin/tool-groups 端点接口测试:直接调用 route handler
 * (Request → Response),真实 Postgres(compose.dev.yaml)。
 * getCurrentSession 桩接(逐例重置);断言以 HTTP 状态码 + body 判别;
 * 落库以裸读 tool/agent_tool_binding 表为期望来源(禁由被测层推导);
 * 组级联动启停与装配传导真值在本文件收口(S-09/12/13,BR-5/6/9)。
 */
import { eq, inArray } from "drizzle-orm";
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
vi.mock("@/share/ai/agent-client", () => ({
  adminListAgents: agentClientMocks.adminListAgents,
}));

import { POST as groupStatePOST } from "@/app/api/admin/tool-groups/[groupKey]/state/route";
import { GET as groupAffectedGET } from "@/app/api/admin/tool-groups/[groupKey]/affected-agents/route";
import { GET as assemblyGET } from "@/app/api/internal/tool-assembly/route";
import { PUT as agentToolsPUT } from "@/app/api/admin/agents/[id]/tools/route";
import {
  API_ROUTES,
  apiAdminAgentTools,
  apiAdminToolGroupState,
} from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import { TOOL_GROUP_CALENDAR_CRUD } from "@/feature/tool/validation";
import { db } from "@/config/db";
import { agentToolBinding, tool } from "@/db/schema";

const ORIGIN = "http://localhost";
const GROUP_MEMBERS = [
  "calendar_query",
  "calendar_create",
  "calendar_update",
  "calendar_delete",
];

afterAll(async () => {
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  agentClientMocks.adminListAgents.mockReset();
});

function signInAdmin(): void {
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
}

function context(groupKey: string): { params: Promise<{ groupKey: string }> } {
  return { params: Promise.resolve({ groupKey }) };
}

function groupStateRequest(groupKey: string, body: unknown): Request {
  return new Request(`${ORIGIN}${apiAdminToolGroupState(groupKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

/** 直插组内四工具行(组键值域内成员;键唯一造号防撞既有种子)。 */
async function makeGroupTools(): Promise<string[]> {
  const rows = GROUP_MEMBERS.map((key) => ({
    category: "internal",
    key: `${key}-${crypto.randomUUID().slice(0, 8)}`,
    name: `组员工具-${key}-${crypto.randomUUID().slice(0, 8)}`,
    description: "工具组接口测试",
    enabled: true,
    toolGroupKey: TOOL_GROUP_CALENDAR_CRUD,
    ownerId: "admin-1",
  }));
  await db.insert(tool).values(rows);
  const inserted = await db
    .select({ id: tool.id })
    .from(tool)
    .where(
      inArray(
        tool.key,
        rows.map((r) => r.key),
      ),
    );
  return inserted.map((r) => r.id).sort();
}

async function toolRowsByIds(ids: string[]) {
  return db.select().from(tool).where(inArray(tool.id, ids));
}

async function bindingsOfAgent(agentId: string) {
  return db
    .select()
    .from(agentToolBinding)
    .where(eq(agentToolBinding.agentId, agentId));
}

describe("/api/admin/tool-groups/[groupKey](tests/endpoint/admin/tool-groups)", () => {
  it("受影响 agent 反查:绑定成员工具的 agent 出现在清单", async () => {
    signInAdmin();
    const memberIds = await makeGroupTools();
    const agentId = `agt-grp-${crypto.randomUUID().slice(0, 8)}`;
    await db
      .insert(agentToolBinding)
      .values({ agentId, toolId: memberIds[0]! });
    // python 管理端清单桩(名称补全真源在框架存储,先例同 admin-agent-publish)
    agentClientMocks.adminListAgents.mockResolvedValue([
      { id: agentId, name: "组受影响角色" },
    ]);

    const response = await groupAffectedGET(
      new Request(
        `${ORIGIN}/api/admin/tool-groups/${TOOL_GROUP_CALENDAR_CRUD}/affected-agents`,
        { method: "GET" },
      ),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    const body = (await response.json()) as {
      ok: boolean;
      data: { agents: { agentId: string }[] };
    };
    expect(body.ok).toBe(true);
    expect(body.data.agents.map((a) => a.agentId)).toContain(agentId);
  });

  it("组停用未带踢出确认(BR-6)→ 409 TOOL_KICK_REQUIRED,成员行未动", async () => {
    signInAdmin();
    const memberIds = await makeGroupTools();
    await db
      .insert(agentToolBinding)
      .values({ agentId: "agt-kick", toolId: memberIds[0]! });

    const response = await groupStatePOST(
      groupStateRequest(TOOL_GROUP_CALENDAR_CRUD, {
        enabled: false,
        confirmKick: false,
      }),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    expect(response.status).toBe(409);

    const rows = await toolRowsByIds(memberIds);
    expect(rows.map((r) => r.enabled)).toEqual([true, true, true, true]);
  });

  it("组停用带确认(S-12)→ 成员行整组翻转 enabled=false,绑定关联行删除", async () => {
    signInAdmin();
    const memberIds = await makeGroupTools();
    const agentId = `agt-dis-${crypto.randomUUID().slice(0, 8)}`;
    await db.insert(agentToolBinding).values([
      { agentId, toolId: memberIds[0]! },
      { agentId, toolId: memberIds[1]! },
    ]);

    const response = await groupStatePOST(
      groupStateRequest(TOOL_GROUP_CALENDAR_CRUD, {
        enabled: false,
        confirmKick: true,
      }),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    expect(response.status).toBe(200);

    // 落库真值:成员行整组翻转
    const rows = await toolRowsByIds(memberIds);
    expect(rows.map((r) => r.enabled)).toEqual([false, false, false, false]);
    // 踢出真值:绑定关联行删除
    expect(await bindingsOfAgent(agentId)).toHaveLength(0);

    // BR-9 装配传导:组停用后装配清单不含任何成员 key
    const assemblyResponse = await assemblyGET(
      new Request(
        `${ORIGIN}${API_ROUTES.internalToolAssembly}?agentId=${agentId}`,
        {
          method: "GET",
          headers: { "x-service-token": process.env.AGENT_SERVICE_TOKEN ?? "" },
        },
      ),
    );
    const assemblyBody = (await assemblyResponse.json()) as {
      ok: boolean;
      data: { tools: { kind: string; key?: string }[] };
    };
    expect(assemblyBody.ok).toBe(true);
    const keys = assemblyBody.data.tools
      .filter((t) => t.kind === "internal")
      .map((t) => t.key);
    for (const memberKey of GROUP_MEMBERS) {
      expect(keys.some((k) => k?.startsWith(memberKey))).toBe(false);
    }
  });

  it("重新启用(S-12 双向)→ 成员行整组翻转回 enabled=true", async () => {
    signInAdmin();
    const memberIds = await makeGroupTools();

    const disableResponse = await groupStatePOST(
      groupStateRequest(TOOL_GROUP_CALENDAR_CRUD, {
        enabled: false,
        confirmKick: true,
      }),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    expect(disableResponse.status).toBe(200);

    const enableResponse = await groupStatePOST(
      groupStateRequest(TOOL_GROUP_CALENDAR_CRUD, {
        enabled: true,
        confirmKick: false,
      }),
      context(TOOL_GROUP_CALENDAR_CRUD),
    );
    expect(enableResponse.status).toBe(200);

    const rows = await toolRowsByIds(memberIds);
    expect(rows.map((r) => r.enabled)).toEqual([true, true, true, true]);
  });

  it("整组原子性(BR-5,S-13):agent 工具配置仅提交部分组员 → 409 TOOL_GROUP_PARTIAL,绑定未动", async () => {
    signInAdmin();
    const memberIds = await makeGroupTools();
    const agentId = `agt-partial-${crypto.randomUUID().slice(0, 8)}`;

    const response = await agentToolsPUT(
      new Request(`${ORIGIN}${apiAdminAgentTools(agentId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ toolIds: [memberIds[0], memberIds[1]] }),
      }),
      { params: Promise.resolve({ id: agentId }) },
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "AI_TOOL_GROUP_PARTIAL",
    });
    expect(await bindingsOfAgent(agentId)).toHaveLength(0);
  });
});
