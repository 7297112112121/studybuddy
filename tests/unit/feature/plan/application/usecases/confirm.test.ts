/**
 * 计划 AI 删除确认 service 单测:确认请求两段语义——创建段(计划校验 +
 * 生成 requestId 落 Redis TTL)、删除执行段断言(携确认请求 id 时强制
 * 校验,BR-5;标记缺失即 PLAN_CONFIRM_MISSING,BR-6)。标记段复用既有
 * confirm-delete 链路(键词汇同款,域无关),不在本靶重复。
 * DB 与 Redis 桩接相邻层,落库/缓存真值归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { redis } from "@/config/redis";
import { API_ERROR } from "@/config/error";
import { AI_ERROR } from "@/share/ai/error";

import {
  assertPlanDeleteConfirmed,
  createPlanConfirmRequest,
} from "@/feature/plan/application/usecases/confirm";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));
vi.mock("@/config/redis", () => ({
  redis: { set: vi.fn(), get: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const redisSetMock = vi.mocked(redis.set);
const redisGetMock = vi.mocked(redis.get);

/** 桩定 select 链:from/where 暴露为可观测 mock,恒返回给定行序。 */
function stubSelectRows(rows: unknown[]): {
  fromMock: ReturnType<typeof vi.fn>;
  whereMock: ReturnType<typeof vi.fn>;
} {
  const whereMock = vi.fn().mockResolvedValue(rows);
  const fromMock = vi.fn(() => ({ where: whereMock }));
  selectMock.mockReturnValue({ from: fromMock } as never);
  return { fromMock, whereMock };
}

beforeEach(() => {
  selectMock.mockReset();
  redisSetMock.mockReset();
  redisGetMock.mockReset();
});

describe("createPlanConfirmRequest:创建段(S-06①)", () => {
  it("计划命中本人 → 生成 requestId 并写 Redis(TTL 当轮有效),回执卡片载荷含计划名", async () => {
    stubSelectRows([{ id: "plan-1", name: "三周复习计划" }]);
    redisSetMock.mockResolvedValue("OK");

    const view = await createPlanConfirmRequest("user-1", "plan-1");

    expect(view.planId).toBe("plan-1");
    expect(view.planName).toBe("三周复习计划");
    expect(view.requestId).not.toBe("");
    expect(redisSetMock).toHaveBeenCalledTimes(1);
    expect(redisSetMock.mock.calls[0][0]).toContain("user-1");
    expect(redisSetMock.mock.calls[0][0]).toContain(view.requestId);
    expect(redisSetMock.mock.calls[0][2]).toBe("EX");
    expect(redisSetMock.mock.calls[0][3]).toBeGreaterThan(0);
  });

  it("计划不存在或不属于该用户 → 拒绝 NOT_FOUND,不写 Redis", async () => {
    stubSelectRows([]);

    await expect(
      createPlanConfirmRequest("user-1", "plan-missing"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(redisSetMock).not.toHaveBeenCalled();
  });
});

describe("assertPlanDeleteConfirmed:执行段断言(BR-5/BR-6)", () => {
  it("标记已确认 → 断言通过,不抛错", async () => {
    redisGetMock.mockResolvedValue("confirmed");

    await expect(
      assertPlanDeleteConfirmed("user-1", "req-1"),
    ).resolves.toBeUndefined();
  });

  it("标记 pending(未经用户确认)→ 拒绝 PLAN_CONFIRM_REQUIRED", async () => {
    redisGetMock.mockResolvedValue("pending");

    await expect(
      assertPlanDeleteConfirmed("user-1", "req-1"),
    ).rejects.toMatchObject({ code: AI_ERROR.PLAN_CONFIRM_REQUIRED });
  });

  it("标记缺失(过期/刷新失效)→ 拒绝 PLAN_CONFIRM_MISSING", async () => {
    redisGetMock.mockResolvedValue(null);

    await expect(
      assertPlanDeleteConfirmed("user-1", "req-gone"),
    ).rejects.toMatchObject({ code: AI_ERROR.PLAN_CONFIRM_MISSING });
  });
});
