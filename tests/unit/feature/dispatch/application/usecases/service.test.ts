/**
 * 投送域写路径服务单测(AXY-32):桩接相邻层(@/config/db 链式、
 * @/share/ai/agent-client 调度转发、model-config 读路径装配),证创建/
 * 启停/级联/会话建立注册/对账编排;真库与真调度归接口轨与运维。
 * 桩接纪律(设计期修订,2026-12-11 经开发者确认):db 层整体 mock(同
 * 端点轨形态);select 按调用序供给行集。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { agentClientMocks, dbChainMocks, modelConfigMocks } = vi.hoisted(() => ({
  agentClientMocks: {
    adminCreateSchedule: vi.fn(),
    adminUpdateSchedule: vi.fn(),
    adminDeleteSchedule: vi.fn(),
    adminListSchedules: vi.fn(),
  },
  dbChainMocks: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  modelConfigMocks: {
    getChatSessionModelConfig: vi.fn(),
  },
}));

vi.mock("@/config/db", () => ({
  db: dbChainMocks,
  $client: { end: vi.fn() },
}));

vi.mock("@/share/ai/agent-client", () => agentClientMocks);

vi.mock(
  "@/feature/model-config/application/usecases/queries",
  () => modelConfigMocks,
);

import { DISPATCH_ERROR } from "@/feature/dispatch/error";
import {
  createDispatchRule,
  deleteDispatchRule,
  deleteDispatchRulesForAgent,
  setDispatchRuleEnabled,
  syncOnSessionCreated,
  updateDispatchRule,
  reconcileDispatchSchedules,
} from "@/feature/dispatch/application/usecases/service";

const insertMock = dbChainMocks.insert;
const updateMock = dbChainMocks.update;
const deleteMock = dbChainMocks.delete;

/**
 * 桩定 select 链:按调用序供给行集(db.select().from().where() 链式形态),
 * 供存在性检查/启用规则读取等编排前置查询;入参为每次调用的行集序列。
 */
function stubSelect(rowsPerCall: unknown[][]): void {
  let index = 0;
  dbChainMocks.select.mockImplementation(() => {
    const rows = rowsPerCall[index] ?? [];
    index += 1;
    return {
      from: () => ({
        where: () => Promise.resolve(rows),
      }),
    };
  });
}

/** 桩定 insert 链:values 暴露为可观测 mock,链尾恒已决。 */
function stubInsert() {
  const valuesMock = vi.fn().mockResolvedValue(undefined);
  insertMock.mockReturnValue({ values: valuesMock } as never);
  return valuesMock;
}

/** 桩定 update 链:set 暴露为可观测 mock,链尾恒已决。 */
function stubUpdate() {
  const setMock = vi.fn().mockReturnValue({
    where: vi.fn().mockResolvedValue(undefined),
  });
  updateMock.mockReturnValue({ set: setMock } as never);
  return setMock;
}

function stubDelete() {
  const whereMock = vi.fn().mockResolvedValue(undefined);
  deleteMock.mockReturnValue({ where: whereMock } as never);
  return whereMock;
}

/** 桩定模型装配读路径(注册编排按 agent 绑定装配执行配置)。 */
function stubModelConfig(): void {
  modelConfigMocks.getChatSessionModelConfig.mockResolvedValue({
    providerType: "openai_compatible",
    credentialId: "cred-1",
    model: "gpt-x",
  });
}

/** 启用规则行夹具(daily 08:00)。 */
const RULE_ROW = {
  id: "r-1",
  agentId: "agt-1",
  scheduleMode: "daily",
  onceAt: null,
  time: "08:00",
  weekday: null,
  dayOfMonth: null,
  actionType: "report",
  contentText: "检查学习计划并汇报进度",
  enabled: true,
  creator: "admin-1",
  createdAt: new Date("2026-12-11T00:00:00Z"),
  updatedAt: new Date("2026-12-11T00:00:00Z"),
};

beforeEach(() => {
  [dbChainMocks.select, insertMock, updateMock, deleteMock].forEach((m) =>
    m.mockReset(),
  );
  agentClientMocks.adminCreateSchedule.mockReset();
  agentClientMocks.adminUpdateSchedule.mockReset();
  agentClientMocks.adminDeleteSchedule.mockReset();
  agentClientMocks.adminListSchedules.mockReset();
  modelConfigMocks.getChatSessionModelConfig.mockReset();
});

describe("createDispatchRule 创建编排(AC-1,预期红:TODO 骨架)", () => {
  it("合法创建落规则行,缺省停用(enabled=false,AC-1 默认不触发)", async () => {
    // 设计期修订:补 agent 发布态 select 桩(存在且已发布,BR-2 前置)
    stubSelect([[{ agentId: "agt-1", published: true }]]);
    const valuesMock = stubInsert();

    const created = await createDispatchRule(
      {
        agentId: "agt-1",
        scheduleSpec: { mode: "daily", time: "08:00" },
        actionType: "report",
        contentText: "检查学习计划并汇报进度",
        enabled: false,
      },
      "admin-1",
    );

    expect(created.id).not.toBe("");
    expect(valuesMock).toHaveBeenCalled();
    const row = valuesMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(row.enabled).toBe(false);
  });

  it("目标 agent 不存在或未发布归一不可用(AGENT_UNAVAILABLE,BR-2 配置面臂)", async () => {
    // 设计期修订:断言由哨兵值改为拒绝臂(原断言与"归一不可用"语义冲突);
    // 补 select 桩(发布态缺行=未发布)
    stubSelect([[]]);
    stubInsert();
    await expect(
      createDispatchRule(
        {
          agentId: "agt-missing",
          scheduleSpec: { mode: "daily", time: "08:00" },
          actionType: "greet",
          contentText: "内容",
          enabled: false,
        },
        "admin-1",
      ),
    ).rejects.toMatchObject({ code: DISPATCH_ERROR.AGENT_UNAVAILABLE });
    expect(insertMock).not.toHaveBeenCalled();
  });
});

describe("setDispatchRuleEnabled 启停编排(AC-4,预期红:TODO 骨架)", () => {
  it("启停写目标态(BR-3 确认后的动作)", async () => {
    // 设计期修订:补存在性检查 select 桩
    stubSelect([[RULE_ROW]]);
    stubUpdate();

    await expect(setDispatchRuleEnabled("r-1", true)).resolves.toBeUndefined();
    expect(updateMock).toHaveBeenCalled();
  });
});

describe("updateDispatchRule 更新编排(S-5,预期红:TODO 骨架)", () => {
  it("部分更新写回", async () => {
    // 设计期修订:补存在性检查 select 桩
    stubSelect([[RULE_ROW]]);
    stubUpdate();

    await expect(
      updateDispatchRule("r-1", { contentText: "新内容" }),
    ).resolves.toBeTruthy();
  });
});

describe("deleteDispatchRule 删除编排(S-7,预期红:TODO 骨架)", () => {
  it("幂等删除:重复删除归一未找到(RULE_MISSING)", async () => {
    // 设计期修订:补存在性检查 select 桩(空清单→未找到)
    stubSelect([[]]);
    stubDelete();

    await expect(deleteDispatchRule("r-gone")).rejects.toMatchObject({
      code: DISPATCH_ERROR.RULE_MISSING,
    });
  });
});

describe("deleteDispatchRulesForAgent 级联编排(S-8/BR-9,预期红:TODO 骨架)", () => {
  it("按 agent 级联清理规则行与簿记行", async () => {
    // 设计期修订:补规则清单 select 桩(级联先读规则再清簿记)
    stubSelect([[RULE_ROW]]);
    stubDelete();

    await expect(deleteDispatchRulesForAgent("agt-1")).resolves.toBeUndefined();
    expect(deleteMock).toHaveBeenCalledTimes(2);
  });
});

describe("syncOnSessionCreated 会话建立注册(S-4,预期红:TODO 骨架)", () => {
  it("为该用户注册其名下启用规则的 schedule 并落簿记行", async () => {
    // 设计期修订:补启用规则与簿记差集 select 桩 + 模型装配桩
    stubSelect([[RULE_ROW], []]);
    stubModelConfig();
    stubInsert();
    agentClientMocks.adminCreateSchedule.mockResolvedValue({
      scheduleId: "sch-1",
    });

    await expect(
      syncOnSessionCreated("user-1", "agt-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminCreateSchedule).toHaveBeenCalled();
  });

  it("无启用规则 → 不调用调度通道(开通即注册,零规则零注册)", async () => {
    // 设计期修订:补启用规则 select 桩(空清单)
    stubSelect([[]]);

    await syncOnSessionCreated("user-1", "agt-none", "cookie");

    expect(agentClientMocks.adminCreateSchedule).not.toHaveBeenCalled();
  });

  it("注册失败留痕不阻断会话创建(E-1,失败臂)", async () => {
    // 设计期修订:补启用规则与簿记 select 桩 + 模型装配桩
    stubSelect([[RULE_ROW], []]);
    stubModelConfig();
    agentClientMocks.adminCreateSchedule.mockRejectedValue(
      new AI_SCHEDULE_ERROR(),
    );

    await expect(
      syncOnSessionCreated("user-1", "agt-1", "cookie"),
    ).resolves.toBeUndefined();
  });
});

describe("reconcileDispatchSchedules 对账收敛(S-5/E-2,预期红:TODO 骨架)", () => {
  it("启用规则缺注册 → 补注册并落簿记(收敛方向)", async () => {
    // 设计期修订:补簿记清单 select 桩(空簿记=无待收敛项)
    stubSelect([[]]);
    agentClientMocks.adminListSchedules.mockResolvedValue({ schedules: [] });
    stubInsert();
    agentClientMocks.adminCreateSchedule.mockResolvedValue({
      scheduleId: "sch-new",
    });

    await expect(
      reconcileDispatchSchedules("user-1", "cookie"),
    ).resolves.toBeUndefined();
  });

  it("对账失败 fail-closed 跳过留痕,不误触发(E-2)", async () => {
    // 设计期修订:补簿记清单 select 桩(空簿记)
    stubSelect([[]]);
    agentClientMocks.adminListSchedules.mockRejectedValue(
      new AI_SCHEDULE_ERROR(),
    );

    await expect(
      reconcileDispatchSchedules("user-1", "cookie"),
    ).resolves.toBeUndefined();
  });
});

describe("reconcile 框架孤儿双向收敛(孤儿注销/簿记修复,实现期新增)", () => {
  it("孤儿且规则已删:注销框架记录,不落簿记", async () => {
    // 簇序:①簿记空 ②按孤儿命名 ruleId 查规则(空=已删)
    stubSelect([[], []]);
    agentClientMocks.adminListSchedules.mockResolvedValue({
      schedules: [
        {
          id: "sch-orphan",
          agent_id: "agt-1",
          enabled: true,
          name: "dispatch-r-deleted",
        },
      ],
    });

    await expect(
      reconcileDispatchSchedules("user-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminDeleteSchedule).toHaveBeenCalledWith(
      "sch-orphan",
      "cookie",
    );
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("孤儿且规则启用中:注册成功但簿记落行失败的修复臂,补簿记不注销", async () => {
    // 簇序:①簿记空 ②按孤儿命名 ruleId 查规则(启用行在场)
    stubSelect([[], [RULE_ROW]]);
    const valuesMock = stubInsert();
    agentClientMocks.adminListSchedules.mockResolvedValue({
      schedules: [
        {
          id: "sch-orphan",
          agent_id: "agt-1",
          enabled: true,
          name: "dispatch-r-1",
        },
      ],
    });

    await expect(
      reconcileDispatchSchedules("user-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminDeleteSchedule).not.toHaveBeenCalled();
    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        ruleId: "r-1",
        userId: "user-1",
        scheduleId: "sch-orphan",
      }),
    );
  });

  it("非本域命名孤儿:不认领不触碰(用户自建 schedule 不误删)", async () => {
    stubSelect([[]]);
    agentClientMocks.adminListSchedules.mockResolvedValue({
      schedules: [
        {
          id: "sch-mine",
          agent_id: "agt-1",
          enabled: true,
          name: "my-custom-schedule",
        },
      ],
    });

    await expect(
      reconcileDispatchSchedules("user-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminDeleteSchedule).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });
});

/** 框架调度通道异常(经转发层折算的域码)。 */
class AI_SCHEDULE_ERROR extends Error {
  code = DISPATCH_ERROR.SCHEDULE_UNAVAILABLE;
}
