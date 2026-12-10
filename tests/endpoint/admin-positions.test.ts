/**
 * /api/admin/positions 端点直调 + 落库真值接口测试:route handler 以
 * Request 直调(不经 HTTP 层),PG 真依赖不桩接;python 无下游不触达。
 * 会话读取以 vi.mock 桩接(逐例重置);隔离靠唯一造号,afterAll 清理
 * 本文件造数。
 * 预期运行结果全红(职位服务为骨架占位),等待实现落地。
 */
import { eq, like } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

import { GET, POST } from "@/app/api/admin/positions/route";
import { DELETE, PUT } from "@/app/api/admin/positions/[id]/route";
import { API_ROUTES, apiAdminPosition } from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { position } from "@/db/schema";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import {
  POSITION_NAME_MAX,
  POSITION_PROMPT_MAX,
} from "@/feature/position/validation";

const ORIGIN = "http://localhost";
const NAME_PREFIX = "t26p";

afterAll(async () => {
  // 清理本文件造数(按名称前缀,含历史红跑残留)
  await db.delete(position).where(like(position.name, `${NAME_PREFIX}-%`));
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

function uniqueName(tag: string): string {
  // 造号名含前后缀合计须落在职位名称上限(20 字)内
  return `${NAME_PREFIX}-${tag}-${crypto.randomUUID().slice(0, 6)}`;
}

function jsonRequest(path: string, method: string, body?: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

function context(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

async function createPositionViaEndpoint(name: string): Promise<Response> {
  return POST(
    jsonRequest(API_ROUTES.adminPositions, "POST", {
      name,
      basePrompt: `提示词-${name}`,
    }),
  );
}

describe("职位创建与清单一致(基本流)", () => {
  it("创建成功落库真值逐字对照(名称与基础提示词)", async () => {
    const name = uniqueName("create");
    const response = await createPositionViaEndpoint(name);
    const body = await response.json();

    expect(body.ok).toBe(true);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.name, name));
    expect(rows).toHaveLength(1);
    expect(rows[0].basePrompt).toBe(`提示词-${name}`);
  });

  it("清单读端点与库内真值一致(可选职位与管理员当前清单一致)", async () => {
    const name = uniqueName("list");
    await createPositionViaEndpoint(name);

    const response = await GET(jsonRequest(API_ROUTES.adminPositions, "GET"));
    const body = await response.json();

    expect(body.ok).toBe(true);
    // TODO 断言预留:body.data 含新建职位(按 name 命中),形状对齐
    //   positionViewSchema(id/name/basePrompt/createdAt/updatedAt)
  });
});

describe("唯一冲突", () => {
  it("重名创建归一输入无效(INVALID_INPUT)且库内仍一行", async () => {
    const name = uniqueName("dup");
    await createPositionViaEndpoint(name);

    const response = await createPositionViaEndpoint(name);
    const body = await response.json();

    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.name, name));
    expect(rows).toHaveLength(1);
  });

  it("改名撞他行归一输入无效(INVALID_INPUT)且原数据未动", async () => {
    const nameA = uniqueName("ua");
    const nameB = uniqueName("ub");
    const created = await createPositionViaEndpoint(nameA);
    const createdBody = await created.json();
    await createPositionViaEndpoint(nameB);

    const response = await PUT(
      jsonRequest(apiAdminPosition(createdBody.data.id), "PUT", {
        name: nameB,
      }),
      context(createdBody.data.id),
    );
    const body = await response.json();

    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.id, createdBody.data.id));
    expect(rows[0].name).toBe(nameA);
  });

  it("改名排除自身通过", async () => {
    // TODO 断言预留:同名回提交(PATCH 语义仅名称)→ ok,库内名称不变
  });
});

describe("修改与删除(目标数据不存在)", () => {
  it("修改成功落库新值(缺省合并:仅提交字段参与合并)", async () => {
    // TODO 断言预留:PUT 仅改 basePrompt → 库内名称不变、提示词为新值
  });

  it("修改不存在的职位归一未找到(NOT_FOUND)", async () => {
    const response = await PUT(
      jsonRequest(apiAdminPosition(crypto.randomUUID()), "PUT", {
        name: uniqueName("miss"),
      }),
      context(crypto.randomUUID()),
    );
    const body = await response.json();

    expect(body.error).toBe(API_ERROR.NOT_FOUND);
  });

  it("删除即移出清单,库内无行;再删归一未找到(NOT_FOUND)", async () => {
    const name = uniqueName("del");
    const created = await createPositionViaEndpoint(name);
    const createdBody = await created.json();

    const removed = await DELETE(
      jsonRequest(apiAdminPosition(createdBody.data.id), "DELETE"),
      context(createdBody.data.id),
    );
    expect((await removed.json()).ok).toBe(true);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.id, createdBody.data.id));
    expect(rows).toHaveLength(0);

    const again = await DELETE(
      jsonRequest(apiAdminPosition(createdBody.data.id), "DELETE"),
      context(createdBody.data.id),
    );
    expect((await again.json()).error).toBe(API_ERROR.NOT_FOUND);
  });
});

describe("权限面", () => {
  it("无会话归一未授权(UNAUTHORIZED)且不落库", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const name = uniqueName("anon");

    const response = await createPositionViaEndpoint(name);

    expect((await response.json()).error).toBe(API_ERROR.UNAUTHORIZED);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.name, name));
    expect(rows).toHaveLength(0);
  });

  it("普通角色归一禁止访问(FORBIDDEN)且原数据未动", async () => {
    const name = uniqueName("fbd");
    await createPositionViaEndpoint(name);
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "u-1", name: "学生", username: "stu", role: "user" },
      session: { id: "s2", userId: "u-1", expiresAt: new Date() },
    } satisfies AuthSession);

    const response = await GET(jsonRequest(API_ROUTES.adminPositions, "GET"));

    expect((await response.json()).error).toBe(API_ERROR.FORBIDDEN);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.name, name));
    expect(rows).toHaveLength(1);
  });
});

describe("参数校验(边界)", () => {
  it.each([
    ["空名称", { name: "", basePrompt: "提示词" }, "name"],
    [
      "超上限名称",
      { name: "一".repeat(POSITION_NAME_MAX + 1), basePrompt: "提示词" },
      "name",
    ],
    ["空提示词", { name: uniqueName("v"), basePrompt: "" }, "basePrompt"],
    [
      "超上限提示词",
      {
        name: uniqueName("v"),
        basePrompt: "词".repeat(POSITION_PROMPT_MAX + 1),
      },
      "basePrompt",
    ],
  ])("%s 归一输入无效并携带字段级错误", async (_desc, payload, field) => {
    const response = await POST(
      jsonRequest(API_ROUTES.adminPositions, "POST", payload),
    );
    const body = await response.json();

    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    expect(Object.keys(body.fieldErrors ?? {})).toContain(field);
  });
});

describe("并发", () => {
  it("并发重名创建恰一成功,败者折算输入无效(与完成序无关)", async () => {
    const name = uniqueName("race");

    const responses = await Promise.all([
      createPositionViaEndpoint(name),
      createPositionViaEndpoint(name),
    ]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    const okCount = bodies.filter((b) => b.ok === true).length;
    const failedErrors = bodies
      .filter((b) => b.ok !== true)
      .map((b) => b.error);

    expect(okCount).toBe(1);
    // 穿过预检的并发窗口由 DB 唯一约束兜底,折算为契约码而非兜底码
    expect(failedErrors).toEqual([API_ERROR.INVALID_INPUT]);
    const rows = await db
      .select()
      .from(position)
      .where(eq(position.name, name));
    expect(rows).toHaveLength(1);
  });
});
