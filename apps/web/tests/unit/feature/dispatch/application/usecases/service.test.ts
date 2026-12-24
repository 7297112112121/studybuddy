/**
 * 投送域写路径服务单测(AXY-32):桩接相邻层(@/config/db 链式、
 * @/share/ai/agent-client 调度转发、model-config 读路径装配、logger),
 * 证创建/启停/级联/会话建立注册/对账编排;真库与真调度归接口轨与运维。
 * 桩接纪律(设计期修订,2026-12-11 经开发者确认):db 层整体 mock(同
 * 端点轨形态);select 按调用序供给行集。变异加固(2026-12-12,开发者
 * 批准选 A):注册/落库载荷逐字断言与防御臂/留痕分支补靶——新增断言,
 * 不改既有断言语义。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const { agentClientMocks, dbChainMocks, modelConfigMocks, loggerMocks } =
  vi.hoisted(() => ({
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
    loggerMocks: {
      warn: vi.fn(),
      info: vi.fn(),
    },
  }));

vi.mock("@/config/db", () => ({
  db: dbChainMocks,
  $client: { end: vi.fn() },
}));

vi.mock("@/config/logger", () => ({ logger: loggerMocks }));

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
  rowToDispatchRuleView,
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

/** 注册载荷期望(启用规则行 + 桩定模型装配的逐字折算)。 */
const EXPECTED_REGISTRATION_PAYLOAD = {
  name: "dispatch-r-1",
  description: "检查学习计划并汇报进度",
  cronExpression: "0 8 * * *",
  timezone: "Asia/Shanghai",
  agentId: "agt-1",
  chatModelConfig: {
    type: "openai_compatible",
    credentialId: "cred-1",
    model: "gpt-x",
    modelClass: "",
    parameters: {},
  },
  enabled: true,
  stateful: false,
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
  loggerMocks.warn.mockReset();
  loggerMocks.info.mockReset();
});

describe("rowToDispatchRuleView 投影(闹钟式四形态逐字)", () => {
  const BASE = {
    id: "r-1",
    agentId: "agt-1",
    actionType: "report",
    contentText: "内容",
    enabled: false,
    creator: "admin-1",
    createdAt: new Date("2026-12-11T00:00:00Z"),
    updatedAt: new Date("2026-12-11T08:00:00Z"),
  };

  it("once 行:onceAt 折 ISO,周期字段不出现", () => {
    const view = rowToDispatchRuleView({
      ...BASE,
      scheduleMode: "once",
      onceAt: new Date("2026-12-15T00:30:00Z"),
      time: null,
      weekday: null,
      dayOfMonth: null,
    });
    expect(view).toEqual({
      id: "r-1",
      agentId: "agt-1",
      scheduleSpec: {
        mode: "once",
        onceAt: "2026-12-15T00:30:00.000Z",
      },
      actionType: "report",
      contentText: "内容",
      enabled: false,
      createdAt: "2026-12-11T00:00:00.000Z",
      updatedAt: "2026-12-11T08:00:00.000Z",
    });
  });

  it("weekly 行(周日 0):weekday 在场,onceAt/dayOfMonth 不出现", () => {
    const view = rowToDispatchRuleView({
      ...BASE,
      scheduleMode: "weekly",
      onceAt: null,
      time: "08:05",
      weekday: 0,
      dayOfMonth: null,
    });
    expect(view.scheduleSpec).toEqual({
      mode: "weekly",
      time: "08:05",
      weekday: 0,
    });
  });

  it("monthly 行:dayOfMonth 在场,onceAt/weekday 不出现", () => {
    const view = rowToDispatchRuleView({
      ...BASE,
      scheduleMode: "monthly",
      onceAt: null,
      time: "22:59",
      weekday: null,
      dayOfMonth: 31,
    });
    expect(view.scheduleSpec).toEqual({
      mode: "monthly",
      time: "22:59",
      dayOfMonth: 31,
    });
  });
});

describe("createDispatchRule 创建编排(AC-1)", () => {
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
    expect(valuesMock).toHaveBeenCalledTimes(1);
    expect(valuesMock).toHaveBeenCalledWith({
      id: created.id,
      agentId: "agt-1",
      scheduleMode: "daily",
      onceAt: null,
      time: "08:00",
      weekday: null,
      dayOfMonth: null,
      actionType: "report",
      contentText: "检查学习计划并汇报进度",
      enabled: false,
      creator: "admin-1",
    });
  });

  it("once 形态:onceAt 折 Date 落库,周期字段为 null", async () => {
    stubSelect([[{ agentId: "agt-1", published: true }]]);
    const valuesMock = stubInsert();

    await createDispatchRule(
      {
        agentId: "agt-1",
        scheduleSpec: { mode: "once", onceAt: "2026-12-15T08:30" },
        actionType: "greet",
        contentText: "内容",
        enabled: true,
      },
      "admin-1",
    );

    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduleMode: "once",
        onceAt: new Date("2026-12-15T08:30"),
        time: null,
        weekday: null,
        dayOfMonth: null,
        enabled: true,
      }),
    );
  });

  it("weekly 周日(0)形态:weekday=0 落库(nullish 防御)", async () => {
    stubSelect([[{ agentId: "agt-1", published: true }]]);
    const valuesMock = stubInsert();

    await createDispatchRule(
      {
        agentId: "agt-1",
        scheduleSpec: { mode: "weekly", time: "09:00", weekday: 0 },
        actionType: "greet",
        contentText: "内容",
        enabled: false,
      },
      "admin-1",
    );

    expect(valuesMock).toHaveBeenCalledWith(
      expect.objectContaining({ weekday: 0, dayOfMonth: null }),
    );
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

describe("setDispatchRuleEnabled 启停编排(AC-4)", () => {
  it("启停写目标态与更新时间戳(BR-3 确认后的动作)", async () => {
    // 设计期修订:补存在性检查 select 桩
    stubSelect([[RULE_ROW]]);
    const setMock = stubUpdate();

    await expect(setDispatchRuleEnabled("r-1", true)).resolves.toBeUndefined();
    expect(setMock).toHaveBeenCalledWith({
      enabled: true,
      updatedAt: expect.any(Date),
    });
  });

  it("规则缺失归一未找到(RULE_MISSING)", async () => {
    stubSelect([[]]);
    stubUpdate();

    await expect(setDispatchRuleEnabled("r-gone", true)).rejects.toMatchObject({
      code: DISPATCH_ERROR.RULE_MISSING,
    });
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("updateDispatchRule 更新编排(S-5)", () => {
  it("部分更新:仅 contentText 入 patch,形态字段不动", async () => {
    // 设计期修订:补存在性检查 select 桩
    stubSelect([[RULE_ROW]]);
    const setMock = stubUpdate();

    const view = await updateDispatchRule("r-1", { contentText: "新内容" });

    expect(setMock).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      contentText: "新内容",
    });
    expect(view.scheduleSpec).toEqual({ mode: "daily", time: "08:00" });
    expect(view.contentText).toBe("新内容");
  });

  it("整组更新:动作/内容/定时规格全量入 patch 并合并回视图", async () => {
    stubSelect([[RULE_ROW]]);
    const setMock = stubUpdate();

    const view = await updateDispatchRule("r-1", {
      actionType: "greet",
      contentText: "改写",
      scheduleSpec: { mode: "weekly", time: "09:00", weekday: 0 },
    });

    expect(setMock).toHaveBeenCalledWith({
      updatedAt: expect.any(Date),
      actionType: "greet",
      contentText: "改写",
      scheduleMode: "weekly",
      onceAt: null,
      time: "09:00",
      weekday: 0,
      dayOfMonth: null,
    });
    expect(view).toEqual({
      id: "r-1",
      agentId: "agt-1",
      scheduleSpec: { mode: "weekly", time: "09:00", weekday: 0 },
      actionType: "greet",
      contentText: "改写",
      enabled: true,
      createdAt: "2026-12-11T00:00:00.000Z",
      updatedAt: expect.any(String),
    });
  });

  it("规则缺失归一未找到(RULE_MISSING)", async () => {
    stubSelect([[]]);
    stubUpdate();

    await expect(
      updateDispatchRule("r-gone", { contentText: "内容" }),
    ).rejects.toMatchObject({ code: DISPATCH_ERROR.RULE_MISSING });
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("deleteDispatchRule 删除编排(S-7)", () => {
  it("存在规则:簿记行先行清理,规则行随删", async () => {
    stubSelect([[RULE_ROW]]);
    stubDelete();

    await expect(deleteDispatchRule("r-1")).resolves.toBeUndefined();
    expect(deleteMock).toHaveBeenCalledTimes(2);
  });

  it("幂等删除:重复删除归一未找到(RULE_MISSING)", async () => {
    // 设计期修订:补存在性检查 select 桩(空清单→未找到)
    stubSelect([[]]);
    stubDelete();

    await expect(deleteDispatchRule("r-gone")).rejects.toMatchObject({
      code: DISPATCH_ERROR.RULE_MISSING,
    });
  });
});

describe("deleteDispatchRulesForAgent 级联编排(S-8/BR-9)", () => {
  it("按 agent 级联清理规则行与簿记行", async () => {
    // 设计期修订:补规则清单 select 桩(级联先读规则再清簿记)
    stubSelect([[RULE_ROW]]);
    stubDelete();

    await expect(deleteDispatchRulesForAgent("agt-1")).resolves.toBeUndefined();
    expect(deleteMock).toHaveBeenCalledTimes(2);
  });

  it("无规则行:仅规则删除通道,簿记清理跳过", async () => {
    stubSelect([[]]);
    stubDelete();

    await expect(
      deleteDispatchRulesForAgent("agt-none"),
    ).resolves.toBeUndefined();
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });
});

describe("syncOnSessionCreated 会话建立注册(S-4)", () => {
  it("为该用户注册其名下启用规则的 schedule 并落簿记行(载荷逐字)", async () => {
    // 设计期修订:补启用规则与簿记差集 select 桩 + 模型装配桩
    stubSelect([[RULE_ROW], []]);
    stubModelConfig();
    const valuesMock = stubInsert();
    agentClientMocks.adminCreateSchedule.mockResolvedValue({
      scheduleId: "sch-1",
    });

    await expect(
      syncOnSessionCreated("user-1", "agt-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminCreateSchedule).toHaveBeenCalledWith(
      EXPECTED_REGISTRATION_PAYLOAD,
      "cookie",
    );
    expect(valuesMock).toHaveBeenCalledWith({
      ruleId: "r-1",
      userId: "user-1",
      scheduleId: "sch-1",
    });
    expect(loggerMocks.warn).not.toHaveBeenCalled();
  });

  it("无启用规则 → 不调用调度通道(开通即注册,零规则零注册)", async () => {
    // 设计期修订:补启用规则 select 桩(空清单)
    stubSelect([[]]);

    await syncOnSessionCreated("user-1", "agt-none", "cookie");

    expect(agentClientMocks.adminCreateSchedule).not.toHaveBeenCalled();
    expect(modelConfigMocks.getChatSessionModelConfig).not.toHaveBeenCalled();
  });

  it("已注册规则不再重复注册(簿记差集收敛)", async () => {
    stubSelect([
      [RULE_ROW],
      [
        {
          ruleId: "r-1",
          userId: "user-1",
          scheduleId: "sch-1",
          syncedAt: new Date(),
        },
      ],
    ]);
    stubModelConfig();
    stubInsert();

    await syncOnSessionCreated("user-1", "agt-1", "cookie");

    expect(agentClientMocks.adminCreateSchedule).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("模型绑定缺失:注册跳过留痕,不阻断会话创建", async () => {
    stubSelect([[RULE_ROW], []]);
    modelConfigMocks.getChatSessionModelConfig.mockResolvedValue(null);
    stubInsert();

    await expect(
      syncOnSessionCreated("user-1", "agt-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminCreateSchedule).not.toHaveBeenCalled();
    expect(loggerMocks.warn).toHaveBeenCalledWith(
      { userId: "user-1", agentId: "agt-1" },
      "投送注册跳过:agent 模型绑定缺失",
    );
  });

  it("cron 折算失败:防御臂跳过留痕(校验层已拦的兜底)", async () => {
    const badRow = { ...RULE_ROW, time: "25:00" };
    stubSelect([[badRow], []]);
    stubModelConfig();
    stubInsert();

    await expect(
      syncOnSessionCreated("user-1", "agt-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminCreateSchedule).not.toHaveBeenCalled();
    expect(loggerMocks.warn).toHaveBeenCalledWith(
      { ruleId: "r-1" },
      "投送注册跳过:cron 折算失败",
    );
    expect(insertMock).not.toHaveBeenCalled();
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

    expect(loggerMocks.warn).toHaveBeenCalledWith(
      expect.objectContaining({ ruleId: "r-1", userId: "user-1" }),
      "投送开通注册失败",
    );
  });
});

describe("reconcileDispatchSchedules 对账收敛(S-5/E-2)", () => {
  it("簿记在而框架缺 → 补注册并簇换新簿记(载荷逐字)", async () => {
    stubSelect([
      [
        {
          ruleId: "r-1",
          userId: "user-1",
          scheduleId: "sch-lost",
          syncedAt: new Date("2026-12-11T00:00:00Z"),
        },
      ],
      [RULE_ROW],
    ]);
    stubModelConfig();
    const setMock = stubUpdate();
    agentClientMocks.adminListSchedules.mockResolvedValue({ schedules: [] });
    agentClientMocks.adminCreateSchedule.mockResolvedValue({
      scheduleId: "sch-new",
    });

    await expect(
      reconcileDispatchSchedules("user-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(agentClientMocks.adminCreateSchedule).toHaveBeenCalledWith(
      EXPECTED_REGISTRATION_PAYLOAD,
      "cookie",
    );
    expect(setMock).toHaveBeenCalledWith({
      scheduleId: "sch-new",
      syncedAt: expect.any(Date),
    });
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

    expect(loggerMocks.warn).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "user-1" }),
      "投送对账失败,本轮跳过",
    );
    expect(insertMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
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

  it("孤儿且规则已停用:同样注销框架记录", async () => {
    stubSelect([[], [{ ...RULE_ROW, enabled: false }]]);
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

    await reconcileDispatchSchedules("user-1", "cookie");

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
    expect(valuesMock).toHaveBeenCalledWith({
      ruleId: "r-1",
      userId: "user-1",
      scheduleId: "sch-orphan",
    });
  });

  it("非本域命名孤儿:不认领不触碰,留痕(用户自建 schedule 不误删)", async () => {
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
    expect(loggerMocks.info).toHaveBeenCalledWith(
      { scheduleId: "sch-mine", userId: "user-1" },
      "对账跳过非本域 schedule",
    );
  });

  it("前缀孤儿(name=dispatch- 空 ruleId):同样不认领", async () => {
    stubSelect([[]]);
    agentClientMocks.adminListSchedules.mockResolvedValue({
      schedules: [
        { id: "sch-bare", agent_id: "agt-1", enabled: true, name: "dispatch-" },
      ],
    });

    await reconcileDispatchSchedules("user-1", "cookie");

    expect(agentClientMocks.adminDeleteSchedule).not.toHaveBeenCalled();
    expect(insertMock).not.toHaveBeenCalled();
  });
});

/** 框架调度通道异常(经转发层折算的域码)。 */
class AI_SCHEDULE_ERROR extends Error {
  code = DISPATCH_ERROR.SCHEDULE_UNAVAILABLE;
}
