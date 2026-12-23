/**
 * /api/admin/preset-agents 清单与实例化、/api/admin/agents/[id]/model-binding
 * 换绑、既有 PATCH 预定义防御臂接口测试(AXY-50):直接调用 route handler
 * (Request → Response)。python 下游不在真依赖范围,桩接
 * @/share/ai/agent-client;发布态初始化与 model-config 绑定写桩接对应域
 * 服务(Next 侧编排面);登记表与既有 PATCH 防御臂走真实 PG(真依赖直调,
 * 裸读表为期望来源)。场景 S-02/S-05/S-06/S-08/S-09/S-10/S-13。
 * 断言形状备案:三例断言形状按统一信封修正(AXY-50 编码期,开发者授权,
 * 意图未动);运行前置:preset_agent_registry 迁移已生成并落库。
 */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, adminClientMocks, publishMocks, bindingMocks } =
  vi.hoisted(() => ({
    getCurrentSessionMock: vi.fn(),
    adminClientMocks: {
      adminCreateAgent: vi.fn(),
      adminUpdateAgent: vi.fn(),
      adminListAgents: vi.fn(),
    },
    publishMocks: {
      initAgentPublishState: vi.fn(),
    },
    bindingMocks: {
      upsertAgentModelBinding: vi.fn(),
    },
  }));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/share/ai/agent-client", () => adminClientMocks);

vi.mock("@/feature/agent-publish/application/usecases/service", () => ({
  initAgentPublishState: publishMocks.initAgentPublishState,
}));

vi.mock("@/feature/model-config/application/usecases/service", () => ({
  upsertAgentModelBinding: bindingMocks.upsertAgentModelBinding,
}));

import { eq } from "drizzle-orm";
import { db } from "@/config/db";
import { presetAgentRegistry } from "@/db/schema";
import { GET } from "@/app/api/admin/preset-agents/route";
import { POST } from "@/app/api/admin/preset-agents/[presetId]/instance/route";
import { PUT } from "@/app/api/admin/agents/[id]/model-binding/route";
import { PATCH } from "@/app/api/admin/agents/[id]/route";
import {
  API_ROUTES,
  apiAdminAgent,
  apiAdminAgentModelBinding,
  apiPresetAgentInstance,
} from "@/config/routes";
import { PRESET_ERROR } from "@/feature/preset-agent/error";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";

beforeEach(async () => {
  getCurrentSessionMock.mockReset();
  adminClientMocks.adminCreateAgent.mockReset();
  adminClientMocks.adminUpdateAgent.mockReset();
  adminClientMocks.adminListAgents.mockReset();
  publishMocks.initAgentPublishState.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
  await db.delete(presetAgentRegistry);
});

afterAll(async () => {
  await db.$client.end();
});

/** 会话桩:按角色与属主返回登录态。 */
function signInAs(role: string, userId = "admin-1"): void {
  const session: AuthSession = {
    user: { id: userId, name: "管理员", username: "admin", role },
    session: { id: "s1", userId, expiresAt: new Date() },
  };
  getCurrentSessionMock.mockResolvedValue(session);
}

function postInstance(presetId: string): Request {
  return new Request(`${ORIGIN}${apiPresetAgentInstance(presetId)}`, {
    method: "POST",
  });
}

function putBinding(agentId: string, body: unknown): Request {
  return new Request(`${ORIGIN}${apiAdminAgentModelBinding(agentId)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function patchAgent(agentId: string, body: unknown): Request {
  return new Request(`${ORIGIN}${apiAdminAgent(agentId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function idContext(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

function presetContext(presetId: string): {
  params: Promise<{ presetId: string }>;
} {
  return { params: Promise.resolve({ presetId }) };
}

/** 前置造号:直插登记行(纯外键行直插最小字段,非断言目标)。 */
async function seedRegistry(
  agentId: string,
  presetId: string,
  userId: string,
): Promise<void> {
  await db
    .insert(presetAgentRegistry)
    .values({ id: `reg-${agentId}`, presetId, userId, agentId });
}

describe("GET /api/admin/preset-agents 清单读", () => {
  it("无会话归一 401(S-13)", async () => {
    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.presetAgents}`),
    );
    expect(response.status).toBe(401);
  });

  it("非管理员归一 403(S-13)", async () => {
    signInAs("student");
    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.presetAgents}`),
    );
    expect(response.status).toBe(403);
  });

  it("管理员读清单,回定义文件×登记表合并契约形状(定义条目未添加态,AC-6 链)", async () => {
    signInAs(ADMIN_ROLE);
    const response = await GET(
      new Request(`${ORIGIN}${API_ROUTES.presetAgents}`),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: true,
      data: {
        presets: [
          {
            presetId: "helper-agent",
            name: "作业批改助手",
            description: "系统预定义作业批改助手,支持逐点评判与学习答疑。",
            // UI-1 预定义弹窗化:配置展示字段随视图透出(逐字取定义文件 helper-agent 条目)
            systemPrompt:
              "你是一名严谨、友善的作业批改助手。收到题目、参考要点与学生作答后，逐条评判：答上判 true，未答上判 false，不放宽也不苛求。每条点评一句简短中文，指出判定原因或改进方向，语气鼓励但直率。只依据参考要点评判，不引入要点之外的推断；作答含糊时按最合理解读判定，并在点评中说明。严格遵守任务给定的输出格式，除要求的结构化结果外不输出任何其他内容。",
            added: false,
          },
        ],
      },
    });
  });
});

describe("POST /api/admin/preset-agents/[presetId]/instance 实例化", () => {
  it("管理员添加成功回实例 id 且登记行落库(S-02)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-new-1" });
    publishMocks.initAgentPublishState.mockResolvedValue(undefined);

    const response = await POST(
      postInstance("helper-agent"),
      presetContext("helper-agent"),
    );
    const body = await response.json();
    expect(body).toEqual({ ok: true, data: { agentId: "agt-new-1" } });

    const rows = await db
      .select()
      .from(presetAgentRegistry)
      .where(eq(presetAgentRegistry.agentId, "agt-new-1"));
    expect(rows).toHaveLength(1);
    expect(rows[0]?.userId).toBe("admin-1");
  });

  it("重复添加归一 409 且库内仍单行(S-05)", async () => {
    signInAs(ADMIN_ROLE);
    await seedRegistry("agt-old-1", "helper-agent", "admin-1");

    const response = await POST(
      postInstance("helper-agent"),
      presetContext("helper-agent"),
    );
    expect(response.status).toBe(409);

    const rows = await db
      .select()
      .from(presetAgentRegistry)
      .where(eq(presetAgentRegistry.presetId, "helper-agent"));
    expect(rows).toHaveLength(1);
  });

  it("未知预定义标识归一 404 且不落库(S-10)", async () => {
    signInAs(ADMIN_ROLE);
    const response = await POST(
      postInstance("no-such"),
      presetContext("no-such"),
    );
    expect(response.status).toBe(404);
    const rows = await db.select().from(presetAgentRegistry);
    expect(rows).toHaveLength(0);
  });

  it("并发双添加与完成序无关地只成功一笔且库内单行(S-14)", async () => {
    signInAs(ADMIN_ROLE);
    adminClientMocks.adminCreateAgent.mockImplementation(
      async ({ name }: { name: string }) => ({
        id: `agt-${name}`,
      }),
    );
    publishMocks.initAgentPublishState.mockResolvedValue(undefined);

    const results = await Promise.all([
      POST(postInstance("helper-agent"), presetContext("helper-agent")),
      POST(postInstance("helper-agent"), presetContext("helper-agent")),
    ]);
    const statuses = results.map((r) => r.status).sort();
    // 与完成序无关:恰一笔 2xx,一笔 409(防重拒绝)
    expect(statuses).toEqual([200, 409]);

    const rows = await db
      .select()
      .from(presetAgentRegistry)
      .where(eq(presetAgentRegistry.presetId, "helper-agent"));
    expect(rows).toHaveLength(1);
  });
});

describe("PUT /api/admin/agents/[id]/model-binding 白名单换绑", () => {
  it("非属主归一 403 且绑定写未动(S-09)", async () => {
    signInAs(ADMIN_ROLE, "admin-2");
    await seedRegistry("agt-1", "helper-agent", "admin-1");

    const response = await PUT(
      putBinding("agt-1", { modelConfigId: "mc-1" }),
      idContext("agt-1"),
    );
    expect(response.status).toBe(403);
    expect(bindingMocks.upsertAgentModelBinding).not.toHaveBeenCalled();
  });

  it("普通实例走此通道归一 409 PRESET_NOT_INSTANCE(S-08)", async () => {
    signInAs(ADMIN_ROLE);
    const response = await PUT(
      putBinding("agt-normal", { modelConfigId: "mc-1" }),
      idContext("agt-normal"),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: PRESET_ERROR.PRESET_NOT_INSTANCE,
    });
  });
});

describe("PATCH /api/admin/agents/[id] 预定义实例整表单更新", () => {
  it("整表单修改预定义实例放行并回传预定义身份与模型绑定(AXY-65)", async () => {
    signInAs(ADMIN_ROLE);
    await seedRegistry("agt-pre-1", "helper-agent", "admin-1");
    adminClientMocks.adminUpdateAgent.mockResolvedValue({
      id: "agt-pre-1",
      name: "新名",
      systemPrompt: "",
      createdAt: "2026-12-18T00:00:00",
      editable: true,
      // 本组断言目标为放行与回执合并,chatConfig 形状与判定无关,空壳占位
      chatConfig: {} as never,
    });

    const response = await PATCH(
      patchAgent("agt-pre-1", { name: "新名", modelConfigId: "mc-1" }),
      idContext("agt-pre-1"),
    );
    const body = await response.json();
    const registryRows = await db
      .select()
      .from(presetAgentRegistry)
      .where(eq(presetAgentRegistry.agentId, "agt-pre-1"));

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(adminClientMocks.adminUpdateAgent).toHaveBeenCalledWith(
      "agt-pre-1",
      { name: "新名", modelConfigId: "mc-1" },
      expect.anything(),
    );
    expect(bindingMocks.upsertAgentModelBinding).toHaveBeenCalledWith(
      "agt-pre-1",
      "mc-1",
    );
    expect(body.data.isPreset).toBe(true);
    expect(body.data.modelConfigId).toBe("mc-1");
    expect(registryRows).toHaveLength(1);
  });
});
