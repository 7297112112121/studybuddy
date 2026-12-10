/**
 * agent 工具集读端点真依赖接口测试:直接调用 route handler,真实
 * Postgres;仅 getCurrentSession 桩接(请求上下文)。期望以裸读
 * agentToolBinding 表为准,不由被测服务层推导(接口测试纪律:真依赖、
 * 期望值独立)。读端点不做启用过滤,禁用工具绑定原样回显。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET } from "@/app/api/admin/agents/[id]/tools/route";
import { POST as toolPOST } from "@/app/api/admin/tools/route";
import { API_ROUTES, apiAdminAgentTools } from "@/app/api/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { db } from "@/common/db";
import { agentToolBinding, tool } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const NAME_PREFIX = "t4read";

afterAll(async () => {
  // 清理本文件造数(按名称前缀;先删绑定防 FK 阻断,含历史红跑残留)
  const stale = await db
    .select({ id: tool.id })
    .from(tool)
    .where(like(tool.name, `${NAME_PREFIX}-%`));
  for (const row of stale) {
    await db
      .delete(agentToolBinding)
      .where(eq(agentToolBinding.toolId, row.id));
    await db.delete(tool).where(eq(tool.id, row.id));
  }
  await db.$client.end();
});

beforeEach(() => {
  getCurrentSessionMock.mockReset();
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

function context(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

function makeCreatePayload(tag: string) {
  const suffix = crypto.randomUUID().slice(0, 8);
  return {
    name: `${NAME_PREFIX}-${tag}-${suffix}`,
    description: "",
    isTeamDeveloped: false,
    connectionConfig: {
      transport: "stdio",
      command: "docker",
      args: ["run", "--rm", "srv"],
    },
  };
}

/** 造数:经创建端点落库的默认禁用 mcp 工具,回工具 id。 */
async function makeDisabledTool(tag: string): Promise<string> {
  const payload = makeCreatePayload(tag);
  const created = await toolPOST(
    new Request(`${ORIGIN}${API_ROUTES.adminTools}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    }),
  );
  const body = await created.json();
  expect(body.ok).toBe(true);
  return (body.data as { id: string }).id;
}

/** 造数:绑定到指定 agentId 的禁用工具,回工具 id。 */
async function makeToolBoundTo(tag: string, agentId: string): Promise<string> {
  const toolId = await makeDisabledTool(tag);
  await db.insert(agentToolBinding).values({ agentId, toolId });
  return toolId;
}

describe("agent 工具集读端点(真依赖)", () => {
  it("无绑定 agent 回空清单", async () => {
    const agentId = `agent-${NAME_PREFIX}-empty-${crypto.randomUUID().slice(0, 8)}`;

    const response = await GET(
      new Request(`${ORIGIN}${apiAdminAgentTools(agentId)}`, { method: "GET" }),
      context(agentId),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: true, data: { toolIds: [] } });
  });

  it("绑定清单与裸读绑定表一致,禁用工具绑定不被过滤", async () => {
    const agentId = `agent-${NAME_PREFIX}-${crypto.randomUUID().slice(0, 8)}`;
    await makeToolBoundTo("bind-a", agentId);
    await makeToolBoundTo("bind-b", agentId);

    const response = await GET(
      new Request(`${ORIGIN}${apiAdminAgentTools(agentId)}`, { method: "GET" }),
      context(agentId),
    );
    const body = await response.json();

    // 载荷形状对照读出参契约,直接对 data 断言键
    expect(Object.keys(body.data)).toEqual(["toolIds"]);
    // 期望独立:裸读绑定表为期望来源
    const rows = await db
      .select({ toolId: agentToolBinding.toolId })
      .from(agentToolBinding)
      .where(eq(agentToolBinding.agentId, agentId));
    expect(body.ok).toBe(true);
    expect([...body.data.toolIds].sort()).toEqual(
      rows.map((row) => row.toolId).sort(),
    );
    expect(body.data.toolIds).toHaveLength(2);
  });
});
