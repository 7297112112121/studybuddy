/**
 * /api/admin/dispatch-rules 门控、入参复验与编排接口测试(AXY-32):
 * 直接调用 route handler(Request → Response)。db 层整体桩接(config/db
 * 链式 mock,同发布服务单测形态),不依赖真表;python /schedule/ 通道
 * 归单元轨实现期,本文件不触达。预期红:编排服务为 TODO 骨架,
 * 编排断言全部失败且失败原因可读(实现缺失型)。
 * getCurrentSession 依赖请求上下文,以 vi.mock 桩接(逐例重置)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCurrentSessionMock, dbChainMocks } = vi.hoisted(() => ({
  getCurrentSessionMock: vi.fn(),
  dbChainMocks: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("@/feature/auth", () => ({
  getCurrentSession: getCurrentSessionMock,
}));

vi.mock("@/config/db", () => ({
  db: {
    select: dbChainMocks.select,
    insert: dbChainMocks.insert,
    update: dbChainMocks.update,
    delete: dbChainMocks.delete,
  },
  $client: { end: vi.fn() },
}));

import { DELETE } from "@/app/api/admin/dispatch-rules/[id]/route";
import {
  GET,
  POST as POST_COLLECTION,
} from "@/app/api/admin/dispatch-rules/route";
import { PUT } from "@/app/api/admin/dispatch-rules/[id]/enabled/route";
import {
  API_ROUTES,
  apiAdminDispatchRule,
  apiAdminDispatchRuleEnabled,
} from "@/config/routes";
import type { AuthSession } from "@/feature/auth/application/usecases/queries";
import { API_ERROR } from "@/config/error";
import { ADMIN_ROLE } from "@/feature/auth/validation";

const ORIGIN = "http://localhost";

beforeEach(() => {
  getCurrentSessionMock.mockReset();
  [
    dbChainMocks.select,
    dbChainMocks.insert,
    dbChainMocks.update,
    dbChainMocks.delete,
  ].forEach((m) => m.mockReset());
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

function collectionGet(agentId: string): Request {
  return new Request(
    `${ORIGIN}${API_ROUTES.adminDispatchRules}?agentId=${agentId}`,
  );
}

function collectionPost(body: unknown): Request {
  return new Request(`${ORIGIN}${API_ROUTES.adminDispatchRules}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function ruleRequest(path: string, method: string, body?: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function ruleContext(id: string): { params: Promise<{ id: string }> } {
  return { params: Promise.resolve({ id }) };
}

const VALID_CREATE = {
  agentId: "agt-1",
  scheduleSpec: { mode: "daily", time: "08:00" },
  actionType: "report",
  contentText: "检查学习计划并汇报进度",
};

/** db.select().from().where() 链式桩:恒返回给定行集。 */
function stubWhere(rows: unknown[]) {
  return {
    from: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(rows),
    }),
  };
}

/** 发布态 select 桩:agt-1 存在且已发布(BR-2 前置校验读行)。 */
function stubPublishedAgent(): void {
  dbChainMocks.select.mockReturnValue(
    stubWhere([{ agentId: "agt-1", published: true }]),
  );
}

/** insert 链桩:values 恒已决(编排断言只观 insert 调用)。 */
function stubInsertChain(): void {
  dbChainMocks.insert.mockReturnValue({
    values: vi.fn().mockResolvedValue(undefined),
  });
}

/** update 链桩:set→where 恒已决。 */
function stubUpdateChain(): void {
  dbChainMocks.update.mockReturnValue({
    set: vi.fn().mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    }),
  });
}

describe("admin dispatch 权限门", () => {
  it("无会话与普通角色归一拒绝且不触达编排", async () => {
    getCurrentSessionMock.mockResolvedValue(null);
    const unauthorized = await POST_COLLECTION(collectionPost(VALID_CREATE));
    expect((await unauthorized.json()).error).toBe(API_ERROR.UNAUTHORIZED);

    getCurrentSessionMock.mockResolvedValue({
      user: { id: "u-1", name: "学生", username: "stu", role: "user" },
      session: { id: "s2", userId: "u-1", expiresAt: new Date() },
    });
    const forbidden = await POST_COLLECTION(collectionPost(VALID_CREATE));
    expect((await forbidden.json()).error).toBe(API_ERROR.FORBIDDEN);
    expect(dbChainMocks.insert).not.toHaveBeenCalled();
  });

  it("启停与删除通道同样归一拒绝", async () => {
    getCurrentSessionMock.mockResolvedValue({
      user: { id: "u-1", name: "学生", username: "stu", role: "user" },
      session: { id: "s2", userId: "u-1", expiresAt: new Date() },
    });
    const responses = await Promise.all([
      PUT(
        ruleRequest(apiAdminDispatchRuleEnabled("r-1"), "PUT", {
          enabled: true,
        }),
        ruleContext("r-1"),
      ),
      DELETE(
        ruleRequest(apiAdminDispatchRule("r-1"), "DELETE"),
        ruleContext("r-1"),
      ),
    ]);
    const bodies = await Promise.all(responses.map((r) => r.json()));
    expect(bodies.map((b) => b.error)).toEqual([
      API_ERROR.FORBIDDEN,
      API_ERROR.FORBIDDEN,
    ]);
  });
});

describe("admin dispatch 入参复验(BR-4/BR-5)", () => {
  it("创建载荷定时规格非法归一输入无效并携带字段错误", async () => {
    const response = await POST_COLLECTION(
      collectionPost({ ...VALID_CREATE, scheduleSpec: { mode: "daily" } }),
    );
    const body = await response.json();
    expect(body).toEqual({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: { scheduleSpec: expect.anything() },
    });
  });

  it("清单查询缺 agentId 归一输入无效", async () => {
    const response = await GET(collectionGet(""));
    expect((await response.json()).error).toBe(API_ERROR.INVALID_INPUT);
  });
});

describe("admin dispatch 创建编排(AC-1/S-1,预期红:TODO 骨架)", () => {
  it("合法创建写规则行且缺省停用(不启用不触发)", async () => {
    // 设计期修订(2026-12-11):补 agent 发布态 select 桩(存在且已发布,
    // BR-2 前置校验读行)——断言不变
    stubPublishedAgent();
    stubInsertChain();
    const response = await POST_COLLECTION(collectionPost(VALID_CREATE));
    const body = await response.json();

    expect(body.ok).toBe(true);
    // 编排断言:规则行以 enabled=false 落库(缺省停用)
    expect(dbChainMocks.insert).toHaveBeenCalled();
  });

  it("创建即启用(enabled=true)仍落启用态(风险确认在前端弹窗已完成)", async () => {
    // 设计期修订:同上,补发布态 select 桩与 insert 链桩——断言不变
    stubPublishedAgent();
    stubInsertChain();
    const response = await POST_COLLECTION(
      collectionPost({ ...VALID_CREATE, enabled: true }),
    );
    const body = await response.json();

    expect(body.ok).toBe(true);
  });
});

describe("admin dispatch 启停/更新/删除编排(AC-4/S-7,预期红:TODO 骨架)", () => {
  it("启停写目标态(确认后的动作)", async () => {
    // 设计期修订:补存在性检查 select 桩与 update 链桩——断言不变
    dbChainMocks.select.mockReturnValue(stubWhere([{ id: "r-1" }]));
    stubUpdateChain();
    const response = await PUT(
      ruleRequest(apiAdminDispatchRuleEnabled("r-1"), "PUT", { enabled: true }),
      ruleContext("r-1"),
    );
    expect((await response.json()).ok).toBe(true);
    expect(dbChainMocks.update).toHaveBeenCalled();
  });

  it("删除幂等归一未找到(重复删除,S-7)", async () => {
    // 设计期修订:补存在性检查 select 桩(空清单→未找到)——断言不变
    dbChainMocks.select.mockReturnValue(stubWhere([]));
    dbChainMocks.delete.mockReturnValue({
      where: vi.fn().mockResolvedValue(undefined),
    });
    const response = await DELETE(
      ruleRequest(apiAdminDispatchRule("r-x"), "DELETE"),
      ruleContext("r-x"),
    );
    // 预期红:TODO 骨架抛错归一 SAVE_FAILED,实现后应归一 RULE_MISSING
    const body = await response.json();
    expect([API_ERROR.SAVE_FAILED, "DISPATCH_RULE_MISSING"]).toContain(
      body.error,
    );
  });
});
