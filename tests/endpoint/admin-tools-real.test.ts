/**
 * 工具域写路径真依赖接口测试:直接调用 route handler,真实 Postgres;
 * 仅 getCurrentSession 桩接(请求上下文)。期望以裸读 tool 表为准,不由
 * 被测服务层推导(接口测试纪律:真依赖、期望值独立)。场景编号对照
 * 《场景测试用例表》B1/A6/A10(凭据链延后裁决见计划修正登记,A12 撤除)。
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

// 框架 agent 端点为下游依赖,桩接(测试环境无 python 服务);
// 默认空清单 → 未命中 agentId 走兜底占位臂
vi.mock("@/share/ai/agent-client", () => agentClientMocks);

import { PATCH } from "@/app/api/admin/tools/[id]/route";
import { GET as affectedAgentsGET } from "@/app/api/admin/tools/[id]/affected-agents/route";
import { POST as statePOST } from "@/app/api/admin/tools/[id]/state/route";
import { GET, POST } from "@/app/api/admin/tools/route";
import { PUT as agentToolsPUT } from "@/app/api/admin/agents/[id]/tools/route";
import {
  API_ROUTES,
  apiAdminAgentTools,
  apiAdminTool,
  apiAdminToolAffectedAgents,
  apiAdminToolState,
} from "@/app/api/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { AI_ERROR } from "@/share/ai/error";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { agentToolBinding, tool } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const NAME_PREFIX = "t3real";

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
  agentClientMocks.adminListAgents.mockReset();
  agentClientMocks.adminListAgents.mockResolvedValue([]);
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

function jsonRequest(path: string, method: string, body: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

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

describe("B1/A6 创建(真依赖)", () => {
  it("种子内部工具在清单回 connectionConfig=null(列默认 '{}' 违约修正回归锚)", async () => {
    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.adminTools}`, { method: "GET" }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    const seed = body.data.find(
      (item: { key: string | null }) => item.key === "calendar_query",
    );
    expect(seed).toBeDefined();
    expect(seed.connectionConfig).toBeNull();
  });

  it("B1 创建 mcp 工具默认禁用,行落库 enabled=false", async () => {
    const payload = makeCreatePayload("b1");

    const response = await POST(
      jsonRequest(API_ROUTES.adminTools, "POST", payload),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.enabled).toBe(false);
    expect(body.data.category).toBe("mcp");
    expect(body.data.key).toBeNull();
    // 期望独立:裸读表断言
    const rows = await db
      .select()
      .from(tool)
      .where(eq(tool.name, payload.name));
    expect(rows).toHaveLength(1);
    expect(rows[0].enabled).toBe(false);
  });

  it("A6 重名创建归一输入无效(INVALID_INPUT)", async () => {
    const payload = makeCreatePayload("a6");
    const first = await POST(
      jsonRequest(API_ROUTES.adminTools, "POST", payload),
    );
    expect((await first.json()).ok).toBe(true);

    const second = await POST(
      jsonRequest(API_ROUTES.adminTools, "POST", payload),
    );
    const body = await second.json();

    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
  });
});

describe("A10/编辑(真依赖)", () => {
  it("编辑工具元数据回更新视图,行落库同步", async () => {
    const payload = makeCreatePayload("patch");
    const created = await POST(
      jsonRequest(API_ROUTES.adminTools, "POST", payload),
    );
    const { id } = (await created.json()).data as { id: string };

    const response = await PATCH(
      jsonRequest(apiAdminTool(id), "PATCH", {
        name: `${NAME_PREFIX}-patched`,
        description: "改过",
      }),
      context(id),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.name).toBe(`${NAME_PREFIX}-patched`);
    const rows = await db.select().from(tool).where(eq(tool.id, id));
    expect(rows[0].name).toBe(`${NAME_PREFIX}-patched`);
  });

  it("A10 编辑不存在的工具归一缺失码(NOT_FOUND)", async () => {
    const response = await PATCH(
      jsonRequest(apiAdminTool(crypto.randomUUID()), "PATCH", {
        name: `${NAME_PREFIX}-nope`,
      }),
      context(crypto.randomUUID()),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });
});

async function makeToolWithBinding(tag: string): Promise<string> {
  const payload = makeCreatePayload(tag);
  const created = await POST(
    jsonRequest(API_ROUTES.adminTools, "POST", payload),
  );
  const { id } = (await created.json()).data as { id: string };
  await db.insert(agentToolBinding).values({
    agentId: `agent-${tag}-${crypto.randomUUID().slice(0, 8)}`,
    toolId: id,
  });
  return id;
}

async function countBindings(toolId: string): Promise<number> {
  const rows = await db
    .select()
    .from(agentToolBinding)
    .where(eq(agentToolBinding.toolId, toolId));
  return rows.length;
}

describe("B5/B6 禁用踢出与重启用(真依赖)", () => {
  it("B5 未确认拒绝且绑定保留;确认后禁用+绑定物理清空(A9 同源真验)", async () => {
    const toolId = await makeToolWithBinding("b5");

    const rejected = await statePOST(
      jsonRequest(apiAdminToolState(toolId), "POST", {
        enabled: false,
        confirmKick: false,
      }),
      context(toolId),
    );
    expect((await rejected.json()).error).toBe(AI_ERROR.TOOL_KICK_REQUIRED);
    expect(await countBindings(toolId)).toBe(1);

    const kicked = await statePOST(
      jsonRequest(apiAdminToolState(toolId), "POST", {
        enabled: false,
        confirmKick: true,
      }),
      context(toolId),
    );
    const body = await kicked.json();

    expect(body.ok).toBe(true);
    expect(body.data.enabled).toBe(false);
    // 期望独立:裸读绑定表断言踢出生效
    expect(await countBindings(toolId)).toBe(0);
    const rows = await db.select().from(tool).where(eq(tool.id, toolId));
    expect(rows[0].enabled).toBe(false);
  });

  it("B6 重新启用后绑定不复原", async () => {
    const toolId = await makeToolWithBinding("b6");
    // 先确认踢出
    await statePOST(
      jsonRequest(apiAdminToolState(toolId), "POST", {
        enabled: false,
        confirmKick: true,
      }),
      context(toolId),
    );

    const response = await statePOST(
      jsonRequest(apiAdminToolState(toolId), "POST", { enabled: true }),
      context(toolId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.enabled).toBe(true);
    expect(await countBindings(toolId)).toBe(0);
  });

  it("A11 前置:禁用不存在的工具归一缺失码(NOT_FOUND)", async () => {
    const response = await statePOST(
      jsonRequest(apiAdminToolState(crypto.randomUUID()), "POST", {
        enabled: true,
      }),
      context(crypto.randomUUID()),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });
});

/** 造数:启用中的工具(无绑定,agentId 由调用方指定)。 */
async function makeEnabledTool(tag: string): Promise<string> {
  const payload = makeCreatePayload(tag);
  const created = await POST(
    jsonRequest(API_ROUTES.adminTools, "POST", payload),
  );
  const { id } = (await created.json()).data as { id: string };
  await db.update(tool).set({ enabled: true }).where(eq(tool.id, id));
  return id;
}

async function countBindingsByAgent(agentId: string): Promise<number> {
  const rows = await db
    .select()
    .from(agentToolBinding)
    .where(eq(agentToolBinding.agentId, agentId));
  return rows.length;
}

describe("B3/T5 agent 工具集整组替换(真依赖)", () => {
  const agentId = `agent-t5-${crypto.randomUUID().slice(0, 8)}`;

  it("B3 替换落库,重复提交幂等(结果不变)", async () => {
    const t1 = await makeEnabledTool("b3a");
    const t2 = await makeEnabledTool("b3b");

    const first = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools(agentId), "PUT", { toolIds: [t1, t2] }),
      context(agentId),
    );
    expect((await first.json()).ok).toBe(true);
    expect(await countBindingsByAgent(agentId)).toBe(2);

    const second = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools(agentId), "PUT", { toolIds: [t1, t2] }),
      context(agentId),
    );
    expect((await second.json()).ok).toBe(true);
    expect(await countBindingsByAgent(agentId)).toBe(2);
  });

  it("A7 含未启用工具整组拒绝(TOOL_DISABLED),不落任何绑定", async () => {
    const enabledId = await makeEnabledTool("a7on");
    const disabledPayload = makeCreatePayload("a7off");
    const disabled = await POST(
      jsonRequest(API_ROUTES.adminTools, "POST", disabledPayload),
    );
    const disabledId = ((await disabled.json()).data as { id: string }).id;

    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools(agentId), "PUT", {
        toolIds: [enabledId, disabledId],
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.TOOL_DISABLED });
    // 整组拒绝:旧绑定不被部分写入
    const bindingsForDisabled = await db
      .select()
      .from(agentToolBinding)
      .where(eq(agentToolBinding.toolId, disabledId));
    expect(bindingsForDisabled).toHaveLength(0);
  });

  it("A8 含未知工具整组拒绝(TOOL_MISSING)", async () => {
    const response = await agentToolsPUT(
      jsonRequest(apiAdminAgentTools(agentId), "PUT", {
        toolIds: [crypto.randomUUID()],
      }),
      context(agentId),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: AI_ERROR.TOOL_MISSING });
  });

  it("A11-真 弹窗反查回绑定清单,框架未命中以 agentId 兜底占位", async () => {
    const toolId = await makeToolWithBinding("aff");
    agentClientMocks.adminListAgents.mockResolvedValue([]);

    const response = await affectedAgentsGET(
      new Request(`${ORIGIN}${apiAdminToolAffectedAgents(toolId)}`, {
        method: "GET",
      }),
      context(toolId),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
    expect(body.data.agents).toHaveLength(1);
    expect(body.data.agents[0].agentName).toBe(body.data.agents[0].agentId);
  });

  it("A11-真 查询不存在的工具归一缺失码(NOT_FOUND)", async () => {
    const response = await affectedAgentsGET(
      new Request(
        `${ORIGIN}${apiAdminToolAffectedAgents(crypto.randomUUID())}`,
        { method: "GET" },
      ),
      context(crypto.randomUUID()),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: false, error: API_ERROR.NOT_FOUND });
  });

  it("A14 并发禁用 vs 配置:行锁串行后不变量成立(禁用⇒无绑定残留)", async () => {
    const toolId = await makeEnabledTool("a14");
    await db.insert(agentToolBinding).values({ agentId, toolId });

    const [configResult, disableResult] = await Promise.all([
      agentToolsPUT(
        jsonRequest(apiAdminAgentTools(agentId), "PUT", { toolIds: [toolId] }),
        context(agentId),
      ),
      statePOST(
        jsonRequest(apiAdminToolState(toolId), "POST", {
          enabled: false,
          confirmKick: true,
        }),
        context(toolId),
      ),
    ]);
    const configOk = (await configResult.json()).ok === true;
    const disableBody = await disableResult.json();
    const disableOk = disableBody.ok === true;

    // 至少一边成功;禁用成功 ⇒ 绑定零残留(踢出完整),否则工具仍启用
    const rows = await db.select().from(tool).where(eq(tool.id, toolId));
    const bindings = await countBindings(toolId);
    if (rows[0].enabled === false) {
      expect(disableOk).toBe(true);
      expect(bindings).toBe(0);
    } else {
      expect(
        configOk ||
          disableOk ||
          disableBody.error === AI_ERROR.TOOL_KICK_REQUIRED,
      ).toBe(true);
    }
  });
});
