/**
 * 工具组级 service 单测:组级整体启停(成员行整组翻转 + 踢出,踢出确认
 * 防线同单工具)与 agent 工具配置整组原子性校验(组级成员整组出现或整组
 * 缺席,单勾拒绝——BR-5)。DB 桩接相邻层,落库真值归接口轨。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { AI_ERROR } from "@/share/ai/error";
import { TOOL_GROUP_CALENDAR_CRUD } from "@/feature/tool/validation";

import {
  assertToolGroupIntegrity,
  setToolGroupState,
} from "@/feature/tool/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));

vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const dbMock = vi.mocked(db);

/** 桩定事务:回调透传执行(事务内行锁语义由接口轨真依赖承接)。 */
beforeEach(() => {
  dbMock.transaction.mockReset();
  dbMock.select.mockReset();
  dbMock.update.mockReset();
  dbMock.delete.mockReset();
  vi.mocked(logger.info).mockClear();
  dbMock.transaction.mockImplementation(async (callback) =>
    callback(dbMock as unknown as Parameters<typeof callback>[0]),
  );
});

/** 桩定 select 链(from/where/for):按调用序依次返回给定行集。 */
function stubSelectQueue(queued: unknown[][]): void {
  let call = 0;
  const forMock = vi.fn(async () => queued[call++] ?? []);
  const fromMock = vi.fn(() => ({
    where: () => ({ for: forMock }),
  }));
  dbMock.select.mockReturnValue({ from: fromMock } as never);
}

describe("setToolGroupState:组级整体启停(S-12)", () => {
  it("组不存在(无成员行)→ 拒约 NOT_FOUND", async () => {
    stubSelectQueue([[]]);

    await expect(
      setToolGroupState(
        TOOL_GROUP_CALENDAR_CRUD,
        { enabled: false, confirmKick: true },
        "admin-1",
      ),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });

  it("停用存在绑定的组未携带踢出确认 → 拒约 TOOL_KICK_REQUIRED", async () => {
    stubSelectQueue([
      [{ id: "tool-1", enabled: true, toolGroupKey: TOOL_GROUP_CALENDAR_CRUD }],
      [{ agentId: "agt-1" }],
    ]);

    await expect(
      setToolGroupState(
        TOOL_GROUP_CALENDAR_CRUD,
        { enabled: false, confirmKick: false },
        "admin-1",
      ),
    ).rejects.toMatchObject({ code: AI_ERROR.TOOL_KICK_REQUIRED });
    expect(dbMock.update).not.toHaveBeenCalled();
  });

  it("停用携带踢出确认 → 成员行整组翻转 enabled=false 并删绑定关联行", async () => {
    const memberRows = [
      { id: "tool-1", enabled: true, toolGroupKey: TOOL_GROUP_CALENDAR_CRUD },
      { id: "tool-2", enabled: true, toolGroupKey: TOOL_GROUP_CALENDAR_CRUD },
    ];
    stubSelectQueue([memberRows, [{ agentId: "agt-1" }]]);
    const returningMock = vi.fn().mockResolvedValue(memberRows);
    const setMock = vi.fn(() => ({
      where: () => ({ returning: returningMock }),
    }));
    dbMock.update.mockReturnValue({ set: setMock } as unknown as ReturnType<
      typeof db.update
    >);
    dbMock.delete.mockReturnValue({
      where: () => undefined,
    } as unknown as ReturnType<typeof db.delete>);

    const view = await setToolGroupState(
      TOOL_GROUP_CALENDAR_CRUD,
      { enabled: false, confirmKick: true },
      "admin-1",
    );

    expect(view.enabled).toBe(false);
    expect(dbMock.update).toHaveBeenCalledTimes(2);
    expect(dbMock.delete).toHaveBeenCalled();
    expect(vi.mocked(logger.info)).toHaveBeenCalledWith(
      {
        operatorId: "admin-1",
        groupKey: TOOL_GROUP_CALENDAR_CRUD,
        memberToolIds: ["tool-1", "tool-2"],
        affectedAgentIds: ["agt-1"],
      },
      "工具组停用(踢出)",
    );
  });
});

describe("assertToolGroupIntegrity:整组原子性(BR-5,S-13)", () => {
  const members = [
    { id: "tool-1", toolGroupKey: TOOL_GROUP_CALENDAR_CRUD },
    { id: "tool-2", toolGroupKey: TOOL_GROUP_CALENDAR_CRUD },
    { id: "tool-3", toolGroupKey: TOOL_GROUP_CALENDAR_CRUD },
    { id: "tool-4", toolGroupKey: TOOL_GROUP_CALENDAR_CRUD },
  ];

  it("全组出现 → 通过", () => {
    expect(() =>
      assertToolGroupIntegrity(
        ["tool-1", "tool-2", "tool-3", "tool-4"],
        members,
      ),
    ).not.toThrow();
  });

  it("全组缺席 → 通过", () => {
    expect(() => assertToolGroupIntegrity([], members)).not.toThrow();
  });

  it("非组成员单独出现 → 通过", () => {
    expect(() =>
      assertToolGroupIntegrity(
        ["tool-9"],
        [...members, { id: "tool-9", toolGroupKey: null }],
      ),
    ).not.toThrow();
  });

  it.each([
    [["tool-1"]],
    [["tool-1", "tool-2"]],
    [["tool-1", "tool-2", "tool-3"]],
  ])("组员部分出现(%j)→ 拒约 TOOL_GROUP_PARTIAL", (selected) => {
    expect(() => assertToolGroupIntegrity(selected, members)).toThrowError(
      AI_ERROR.TOOL_GROUP_PARTIAL,
    );
  });
});
