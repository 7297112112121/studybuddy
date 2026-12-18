/**
 * 预定义域写路径服务单测(feature/preset-agent/application/usecases/service):
 * 桩接相邻层(@/config/db、@/share/ai/agent-client、model-config 绑定写、
 * @/config/logger),证防重两步事务(唯一约束抢占+回滚)、白名单换绑
 * 校验与删除清理臂;场景 S-02/S-04/S-05/S-07/S-08/S-09/S-11。
 * 预期全红(实现未落地)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { adminCreateAgent } from "@/share/ai/agent-client";
import { PRESET_ERROR } from "@/feature/preset-agent/error";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { upsertAgentModelBinding } from "@/feature/model-config/application/usecases/service";
import {
  addPresetInstance,
  deletePresetRegistryByAgent,
  updatePresetAgentModelBinding,
} from "@/feature/preset-agent/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));
vi.mock("@/share/ai/agent-client", () => ({
  adminCreateAgent: vi.fn(),
}));
vi.mock("@/feature/model-config/application/usecases/service", () => ({
  upsertAgentModelBinding: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const insertMock = vi.mocked(db.insert);
const deleteMock = vi.mocked(db.delete);
const adminCreateAgentMock = vi.mocked(adminCreateAgent);
const upsertAgentModelBindingMock = vi.mocked(upsertAgentModelBinding);
const loggerInfoMock = vi.mocked(logger.info);

beforeEach(() => {
  [selectMock, insertMock, deleteMock].forEach((m) => m.mockReset());
  adminCreateAgentMock.mockReset();
  upsertAgentModelBindingMock.mockReset();
  loggerInfoMock.mockReset();
});

/**
 * 桩定登记 insert 链:values/onConflictDoNothing/returning 暴露为可观测
 * mock,链尾 returning rows 决定抢占成败(空数组=冲突,BR-02 契约)。
 */
function stubInsertReturning(rows: Array<Record<string, unknown>>): {
  valuesMock: ReturnType<typeof vi.fn>;
  returningMock: ReturnType<typeof vi.fn>;
} {
  const returningMock = vi.fn().mockResolvedValue(rows);
  const valuesMock = vi.fn(() => ({
    onConflictDoNothing: vi.fn(() => ({ returning: returningMock })),
  }));
  insertMock.mockReturnValue({ values: valuesMock } as never);
  return { valuesMock, returningMock };
}

/** 桩定 delete 链:where 暴露为可观测 mock,链尾恒已决(回滚/清理臂)。 */
function stubDelete(): { whereMock: ReturnType<typeof vi.fn> } {
  const whereMock = vi.fn().mockResolvedValue(undefined);
  deleteMock.mockReturnValue({ where: whereMock } as never);
  return { whereMock };
}

/** 桩定登记 select 链:from/where 链尾返回登记行(换绑校验读取)。 */
function stubSelectRows(rows: Array<Record<string, unknown>>): void {
  selectMock.mockReturnValue({
    from: vi.fn(() => ({
      where: vi.fn().mockResolvedValue(rows),
    })),
  } as never);
}

describe("addPresetInstance 实例化添加", () => {
  it("登记抢占成功且框架创建成功时返回实例 id 并留痕(S-02)", async () => {
    const { valuesMock } = stubInsertReturning([{ agentId: "agt-new-1" }]);
    adminCreateAgentMock.mockResolvedValue({ id: "agt-new-1" });

    await expect(
      addPresetInstance({
        presetId: "helper-agent",
        userId: "admin-1",
        cookie: "c",
      }),
    ).resolves.toEqual({ agentId: "agt-new-1" });
    expect(valuesMock).toHaveBeenCalled();
  });

  it("登记已被占用时拒绝且不创建框架实例(S-05)", async () => {
    stubInsertReturning([]);
    await expect(
      addPresetInstance({
        presetId: "helper-agent",
        userId: "admin-1",
        cookie: "c",
      }),
    ).rejects.toMatchObject({ code: PRESET_ERROR.PRESET_ALREADY_ADDED });
    expect(adminCreateAgentMock).not.toHaveBeenCalled();
  });

  it("未知预定义标识时抛 PRESET_MISSING 不落库(S-10)", async () => {
    await expect(
      addPresetInstance({
        presetId: "no-such",
        userId: "admin-1",
        cookie: "c",
      }),
    ).rejects.toMatchObject({ code: PRESET_ERROR.PRESET_MISSING });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("框架创建失败时回滚登记行并原样上抛(S-11)", async () => {
    stubInsertReturning([{ agentId: "agt-new-1" }]);
    const { whereMock } = stubDelete();
    adminCreateAgentMock.mockRejectedValue(new Error("framework down"));

    await expect(
      addPresetInstance({
        presetId: "helper-agent",
        userId: "admin-1",
        cookie: "c",
      }),
    ).rejects.toThrow("framework down");
    expect(whereMock).toHaveBeenCalled();
  });
});

describe("updatePresetAgentModelBinding 白名单换绑", () => {
  it("预定义实例属主换绑成功并更新绑定表(S-07)", async () => {
    stubSelectRows([
      { agentId: "agt-1", presetId: "helper-agent", userId: "admin-1" },
    ]);
    upsertAgentModelBindingMock.mockResolvedValue(undefined);

    await expect(
      updatePresetAgentModelBinding({
        agentId: "agt-1",
        modelConfigId: "mc-1",
        userId: "admin-1",
      }),
    ).resolves.toBeUndefined();
    expect(upsertAgentModelBindingMock).toHaveBeenCalled();
  });

  it("换绑目标不在登记表时抛 PRESET_NOT_INSTANCE(S-08)", async () => {
    stubSelectRows([]);
    await expect(
      updatePresetAgentModelBinding({
        agentId: "agt-x",
        modelConfigId: "mc-1",
        userId: "admin-1",
      }),
    ).rejects.toMatchObject({ code: PRESET_ERROR.PRESET_NOT_INSTANCE });
    expect(upsertAgentModelBindingMock).not.toHaveBeenCalled();
  });

  it("换绑非属主时抛 FORBIDDEN(S-09)", async () => {
    stubSelectRows([
      { agentId: "agt-1", presetId: "helper-agent", userId: "admin-1" },
    ]);
    await expect(
      updatePresetAgentModelBinding({
        agentId: "agt-1",
        modelConfigId: "mc-1",
        userId: "admin-2",
      }),
    ).rejects.toMatchObject({ code: API_ERROR.FORBIDDEN });
    expect(upsertAgentModelBindingMock).not.toHaveBeenCalled();
  });
});

describe("deletePresetRegistryByAgent 删除清理臂", () => {
  it("按实例 id 清理登记行幂等成功,释放后可重加(S-04)", async () => {
    const { whereMock } = stubDelete();
    await expect(deletePresetRegistryByAgent("agt-1")).resolves.toBeUndefined();
    expect(whereMock).toHaveBeenCalled();
  });
});
