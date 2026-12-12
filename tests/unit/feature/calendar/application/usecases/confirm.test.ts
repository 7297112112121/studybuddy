/**
 * 日历 AI 删除确认 service 单测:确认请求两段语义——创建段(条目校验 +
 * 生成 requestId 落 Redis TTL)、标记段(本人 + 状态校验)与删除执行段
 * (deleteEntry 携确认请求 id 时强制校验确认标记,BR-3;标记缺失即
 * CALENDAR_CONFIRM_MISSING,BR-4)。DB 与 Redis 桩接相邻层,落库/缓存
 * 真值归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { redis } from "@/config/redis";
import { API_ERROR } from "@/config/error";
import { AI_ERROR } from "@/share/ai/error";

import {
  createConfirmRequest,
  markConfirmConfirmed,
} from "@/feature/calendar/application/usecases/confirm";
import { deleteEntry } from "@/feature/calendar/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn(), delete: vi.fn() },
}));
vi.mock("@/config/redis", () => ({
  redis: { set: vi.fn(), get: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const redisSetMock = vi.mocked(redis.set);
const redisGetMock = vi.mocked(redis.get);

const deleteMock = vi.mocked(db.delete);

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

/** 桩定 delete 链:returning 恒返回给定行序。 */
function stubDeleteReturning(rows: { id: string }[]): {
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  deleteMock.mockReturnValue({
    where: () => ({ returning: returningMock }),
  } as unknown as ReturnType<typeof db.delete>);
  return { returningMock };
}

beforeEach(() => {
  selectMock.mockReset();
  deleteMock.mockReset();
  redisSetMock.mockReset();
  redisGetMock.mockReset();
});

describe("createConfirmRequest:创建段(S-03①)", () => {
  it("条目命中本人 → 生成 requestId 并写 Redis(TTL 当轮有效),回执卡片载荷", async () => {
    stubSelectRows([
      { id: "entry-1", title: "周会" },
    ]);
    redisSetMock.mockResolvedValue("OK");

    const view = await createConfirmRequest("user-1", "entry-1");

    expect(view.entryId).toBe("entry-1");
    expect(view.title).toBe("周会");
    expect(view.requestId).not.toBe("");
    expect(redisSetMock).toHaveBeenCalledTimes(1);
    expect(redisSetMock.mock.calls[0][0]).toContain("user-1");
    expect(redisSetMock.mock.calls[0][0]).toContain(view.requestId);
    expect(redisSetMock.mock.calls[0][2]).toBe("EX");
    expect(redisSetMock.mock.calls[0][3]).toBeGreaterThan(0);
  });

  it("条目不存在或不属于该用户 → 拒约 NOT_FOUND,不写 Redis", async () => {
    stubSelectRows([]);

    await expect(
      createConfirmRequest("user-1", "entry-missing"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
    expect(redisSetMock).not.toHaveBeenCalled();
  });
});

describe("markConfirmConfirmed:标记段(S-03②)", () => {
  it("标记存在且属本人 → 写入已确认值,正常完成", async () => {
    redisGetMock.mockResolvedValue("pending");

    await expect(
      markConfirmConfirmed("user-1", "req-1"),
    ).resolves.toBeUndefined();
    expect(redisSetMock).toHaveBeenCalledWith(
      expect.stringContaining("req-1"),
      "confirmed",
      "EX",
      expect.any(Number),
    );
  });

  it("标记不存在或已过期 → 拒约 CALENDAR_CONFIRM_MISSING(卡片失效态)", async () => {
    redisGetMock.mockResolvedValue(null);

    await expect(markConfirmConfirmed("user-1", "req-gone")).rejects.toMatchObject(
      { code: AI_ERROR.CALENDAR_CONFIRM_MISSING },
    );
  });
});

describe("deleteEntry 携确认请求 id:执行段(BR-3/BR-4)", () => {
  it("未携 confirmRequestId → 页面口径不变,直接删除", async () => {
    const { returningMock } = stubDeleteReturning([{ id: "entry-1" }]);
    await expect(deleteEntry("user-1", "entry-1")).resolves.toBeUndefined();
    expect(returningMock).toHaveBeenCalled();
    expect(redisGetMock).not.toHaveBeenCalled();
  });

  it("携 confirmRequestId 且已确认 → 执行删除", async () => {
    redisGetMock.mockResolvedValue("confirmed");
    const { returningMock } = stubDeleteReturning([{ id: "entry-1" }]);

    await expect(
      deleteEntry("user-1", "entry-1", { confirmRequestId: "req-1" }),
    ).resolves.toBeUndefined();
    expect(returningMock).toHaveBeenCalled();
  });

  it("携 confirmRequestId 但状态 pending(未经用户确认)→ 拒约 CALENDAR_CONFIRM_REQUIRED,不产生写副作用", async () => {
    redisGetMock.mockResolvedValue("pending");

    await expect(
      deleteEntry("user-1", "entry-1", { confirmRequestId: "req-1" }),
    ).rejects.toMatchObject({ code: AI_ERROR.CALENDAR_CONFIRM_REQUIRED });
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("携 confirmRequestId 但标记缺失(过期/刷新失效)→ 拒约 CALENDAR_CONFIRM_MISSING,不产生写副作用", async () => {
    redisGetMock.mockResolvedValue(null);

    await expect(
      deleteEntry("user-1", "entry-1", { confirmRequestId: "req-gone" }),
    ).rejects.toMatchObject({ code: AI_ERROR.CALENDAR_CONFIRM_MISSING });
    expect(deleteMock).not.toHaveBeenCalled();
  });
});
