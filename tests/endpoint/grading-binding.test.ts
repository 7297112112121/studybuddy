/**
 * /api/admin/grading-binding 端点直调 + 落库真值接口测试(AXY-51):绑定
 * 平台级单行落 Next 库(真依赖直连),python 清单不在真依赖范围(整文件
 * 桩接 @/share/ai/agent-client);会话读取以 vi.mock 桩接(逐例重置)。
 * 隔离靠唯一 agent id/配置名造号,平台单行(afterAll 清理回出厂无行态)。
 * 预期运行结果全红(绑定服务为骨架占位),等待实现落地。场景 S-01~S-08/S-15。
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

import { GET, PUT } from "@/app/api/admin/grading-binding/route";
import { AGENT_PUBLISH_ERROR } from "@/feature/agent-publish/error";
import { API_ERROR } from "@/config/error";
import { API_ROUTES } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import { db } from "@/config/db";
import {
  agentModelBinding,
  agentPublishState,
  gradingBinding,
  modelConfig,
} from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";
const AGENT_PREFIX = "agt-gb-";
const MODEL_PREFIX = "cfg-gb-";

afterAll(async () => {
  // 清理本文件造数(按 agentId/配置名前缀 + 平台绑定行,禁全表删);
  // 平台单行清空即出厂未绑定态,不留残留
  await db.delete(gradingBinding).where(eq(gradingBinding.id, "platform"));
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

/** BR-01 前置造数:目标 agent 绑定真实模型配置行(FK restrict)。 */
async function seedModelBinding(agentId: string): Promise<void> {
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

/** 发布态造数:published 直插(发布闸门不在本文件被测面)。 */
async function seedPublishState(
  agentId: string,
  published: boolean,
): Promise<void> {
  await db
    .insert(agentPublishState)
    .values({ agentId, published })
    .onConflictDoUpdate({
      target: agentPublishState.agentId,
      set: { published, updatedAt: new Date() },
    });
}

beforeEach(async () => {
  // 平台单行逐例清空:隔离靠出厂态复位(任意单例可独立运行),禁依赖前例遗留行
  await db.delete(gradingBinding).where(eq(gradingBinding.id, "platform"));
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

function summaryOf(agentId: string, name: string): AdminAgentSummary {
  return {
    id: agentId,
    name,
    systemPrompt: "",
    createdAt: "2026-12-18T00:00:00",
    editable: true,
    chatConfig: {} as AdminAgentSummary["chatConfig"],
  };
}

function getRequest(): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminGradingBinding}`);
}

function putRequest(body: unknown): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminGradingBinding}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

/** 期望独立来源:裸读平台绑定行(禁以被测链路输出作期望)。 */
async function readBindingRow() {
  const rows = await db
    .select()
    .from(gradingBinding)
    .where(eq(gradingBinding.id, "platform"));
  return rows[0];
}

describe("S-01 绑定基本流(落库真值)", () => {
  it("绑定已发布 agent:单行落库 agentId 正确,回执 bound 视图", async () => {
    const agentId = uniqueAgentId("bind");
    agentClientMocks.adminListAgents.mockResolvedValue([
      summaryOf(agentId, "批改助手"),
    ]);
    await seedModelBinding(agentId);
    await seedPublishState(agentId, true);

    const response = await PUT(putRequest({ agentId }));

    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.data.binding).toEqual({
      state: "bound",
      agentId,
      agentName: "批改助手",
    });
    const row = await readBindingRow();
    expect(row?.agentId).toBe(agentId);
    expect(row?.operatedBy).toBe("admin-1");
  });

  it("绑定后 GET 读回 bound 视图与可选清单", async () => {
    const agentId = uniqueAgentId("readback");
    agentClientMocks.adminListAgents.mockResolvedValue([
      summaryOf(agentId, "批改助手"),
    ]);
    await seedModelBinding(agentId);
    await seedPublishState(agentId, true);
    await PUT(putRequest({ agentId }));

    const body = await (await GET(getRequest())).json();

    expect(body.ok).toBe(true);
    expect(body.data.binding).toEqual({
      state: "bound",
      agentId,
      agentName: "批改助手",
    });
    expect(body.data.options).toEqual([{ agentId, agentName: "批改助手" }]);
  });
});

describe("S-05 切换覆盖(平台级单值)", () => {
  it("已绑 A 切换到已发布 B:单行覆盖为 B", async () => {
    const agentA = uniqueAgentId("switch-a");
    const agentB = uniqueAgentId("switch-b");
    agentClientMocks.adminListAgents.mockResolvedValue([
      summaryOf(agentA, "助手甲"),
      summaryOf(agentB, "助手乙"),
    ]);
    await seedModelBinding(agentA);
    await seedModelBinding(agentB);
    await seedPublishState(agentA, true);
    await seedPublishState(agentB, true);
    await PUT(putRequest({ agentId: agentA }));

    const response = await PUT(putRequest({ agentId: agentB }));

    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.data.binding.agentId).toBe(agentB);
    const rows = await db
      .select()
      .from(gradingBinding)
      .where(eq(gradingBinding.id, "platform"));
    expect(rows).toHaveLength(1);
    expect(rows[0].agentId).toBe(agentB);
  });
});

describe("S-04 BR-01 违反(目标非已发布)", () => {
  it.each([
    ["未发布", false],
    ["发布行缺失(已删清理)", null],
  ])(
    "目标 agent %s 时拒绝(GRADING_BINDING_TARGET_INVALID)且绑定行不动",
    async (_desc, published) => {
      const agentId = uniqueAgentId("invalid-target");
      agentClientMocks.adminListAgents.mockResolvedValue([
        summaryOf(agentId, "目标角色"),
      ]);
      await seedModelBinding(agentId);
      if (published !== null) {
        await seedPublishState(agentId, published);
      }
      await PUT(putRequest({ agentId: uniqueAgentId("holder") }));

      const response = await PUT(putRequest({ agentId }));

      expect((await response.json()).error).toBe(
        AGENT_PUBLISH_ERROR.GRADING_BINDING_TARGET_INVALID,
      );
    },
  );

  it("目标 agent 不在管理端清单(不存在)同样拒绝", async () => {
    agentClientMocks.adminListAgents.mockResolvedValue([]);
    const agentId = uniqueAgentId("missing");

    const response = await PUT(putRequest({ agentId }));

    expect((await response.json()).error).toBe(
      AGENT_PUBLISH_ERROR.GRADING_BINDING_TARGET_INVALID,
    );
    expect(await readBindingRow()).toBeUndefined();
  });
});

describe("S-06/S-07 读面视图(空态/失效推定)", () => {
  it("无绑定行且无已发布 agent:unbound + options 空(S-06 空态)", async () => {
    agentClientMocks.adminListAgents.mockResolvedValue([]);

    const body = await (await GET(getRequest())).json();

    expect(body.ok).toBe(true);
    expect(body.data.binding).toEqual({ state: "unbound" });
    expect(body.data.options).toEqual([]);
  });

  it("绑定行指向下架 agent:invalid 且名称可解析,行不回写(S-07)", async () => {
    const agentId = uniqueAgentId("offline");
    agentClientMocks.adminListAgents.mockResolvedValue([
      summaryOf(agentId, "下架助手"),
    ]);
    await seedPublishState(agentId, false);
    await db.insert(gradingBinding).values({
      id: "platform",
      agentId,
      operatedBy: "admin-1",
    });

    const body = await (await GET(getRequest())).json();

    expect(body.ok).toBe(true);
    expect(body.data.binding).toEqual({
      state: "invalid",
      agentId,
      agentName: "下架助手",
    });
    // 失效推定不回写:绑定行保持原指向
    expect((await readBindingRow())?.agentId).toBe(agentId);
  });

  it("绑定行指向已删 agent:invalid 且名称缺省", async () => {
    const agentId = uniqueAgentId("deleted");
    agentClientMocks.adminListAgents.mockResolvedValue([]);
    await db.insert(gradingBinding).values({
      id: "platform",
      agentId,
      operatedBy: "admin-1",
    });

    const body = await (await GET(getRequest())).json();

    expect(body.data.binding).toEqual({ state: "invalid", agentId });
  });
});

describe("S-02 权限面", () => {
  it("无会话时读与写归一未授权(UNAUTHORIZED)", async () => {
    getCurrentSessionMock.mockResolvedValue(null);

    const bodies = await Promise.all([
      GET(getRequest()).then((r) => r.json()),
      PUT(putRequest({ agentId: uniqueAgentId("anon") })).then((r) => r.json()),
    ]);

    expect(bodies.map((b) => b.error)).toEqual([
      API_ERROR.UNAUTHORIZED,
      API_ERROR.UNAUTHORIZED,
    ]);
    expect(await readBindingRow()).toBeUndefined();
  });

  it("普通角色时读与写归一禁止访问(FORBIDDEN)", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "u-1", name: "学生", username: "stu", role: "user" },
      session: { id: "s2", userId: "u-1", expiresAt: new Date() },
    } satisfies AuthSession);

    const bodies = await Promise.all([
      GET(getRequest()).then((r) => r.json()),
      PUT(putRequest({ agentId: uniqueAgentId("forbidden") })).then((r) =>
        r.json(),
      ),
    ]);

    expect(bodies.map((b) => b.error)).toEqual([
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
    ]);
  });
});

describe("S-03 参数校验(边界)", () => {
  it.each([
    ["缺 agentId", {}],
    ["空 agentId", { agentId: "" }],
    ["非字符串 agentId", { agentId: 123 }],
  ])("%s 归一输入无效(INVALID_INPUT)", async (_desc, payload) => {
    const response = await PUT(putRequest(payload));

    expect((await response.json()).error).toBe(API_ERROR.INVALID_INPUT);
  });
});

describe("S-08 下游依赖异常(python 清单不可达)", () => {
  it("GET 归一加载失败(LOAD_FAILED)", async () => {
    agentClientMocks.adminListAgents.mockRejectedValue(
      new Error("python 不可达"),
    );

    const body = await (await GET(getRequest())).json();

    expect(body.error).toBe(API_ERROR.LOAD_FAILED);
  });

  it("PUT 归一保存失败(SAVE_FAILED)", async () => {
    agentClientMocks.adminListAgents.mockRejectedValue(
      new Error("python 不可达"),
    );

    const body = await (await PUT(putRequest({ agentId: "agt-x" }))).json();

    expect(body.error).toBe(API_ERROR.SAVE_FAILED);
  });
});

describe("S-15 并发切换(同键直证)", () => {
  it("并发绑定多个 agent 与完成序无关:全数受理,终态单行为提交值之一", async () => {
    const agentA = uniqueAgentId("race-a");
    const agentB = uniqueAgentId("race-b");
    const agentC = uniqueAgentId("race-c");
    agentClientMocks.adminListAgents.mockResolvedValue([
      summaryOf(agentA, "甲"),
      summaryOf(agentB, "乙"),
      summaryOf(agentC, "丙"),
    ]);
    for (const agentId of [agentA, agentB, agentC]) {
      await seedModelBinding(agentId);
      await seedPublishState(agentId, true);
    }

    const responses = await Promise.all([
      PUT(putRequest({ agentId: agentA })),
      PUT(putRequest({ agentId: agentB })),
      PUT(putRequest({ agentId: agentC })),
    ]);
    const bodies = await Promise.all(responses.map((r) => r.json()));

    expect(bodies.every((b) => b.ok === true)).toBe(true);
    const rows = await db
      .select()
      .from(gradingBinding)
      .where(eq(gradingBinding.id, "platform"));
    expect(rows).toHaveLength(1);
    expect([agentA, agentB, agentC]).toContain(rows[0].agentId);
  });
});
