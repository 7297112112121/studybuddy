/**
 * 工具域写路径服务单测(src/services/tool/service):桩接相邻层
 * (@/config/db、@/tool/application/usecases/queries、@/share/ai/agent-client),证创建
 * 预检与落库载荷、更新缺省合并、启停行锁门控与踢出编排、工具集整组
 * 替换校验与写入、受影响名单补全与兜底;事务语义归接口轨真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { adminListAgents } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { agentToolBinding, tool } from "@/db/schema";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import {
  createMcpTool,
  listAffectedAgents,
  setToolState,
  updateAgentTools,
  updateTool,
} from "@/feature/tool/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));
vi.mock("@/feature/tool/application/usecases/queries", () => ({
  findToolById: vi.fn(),
  listAffectedAgentIds: vi.fn(),
  rowToView: vi.fn(),
}));
vi.mock("@/share/ai/agent-client", () => ({ adminListAgents: vi.fn() }));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import {
  findToolById,
  listAffectedAgentIds,
  rowToView,
} from "@/feature/tool/application/usecases/queries";

const selectMock = vi.mocked(db.select);
const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const transactionMock = vi.mocked(db.transaction);
const findToolByIdMock = vi.mocked(findToolById);
const listAffectedAgentIdsMock = vi.mocked(listAffectedAgentIds);
const rowToViewMock = vi.mocked(rowToView);
const adminListAgentsMock = vi.mocked(adminListAgents);

/** 工具行造数:字段全显式,期望断言逐字对照。 */
function toolRow(
  overrides: Partial<typeof tool.$inferSelect>,
): typeof tool.$inferSelect {
  return {
    id: "tool-1",
    category: "internal",
    key: "calendar_query",
    name: "日历查询",
    description: "查询用户日历空闲时段",
    enabled: true,
    toolGroupKey: null,
    isTeamDeveloped: false,
    connectionConfig: null,
    credentialId: null,
    ownerId: "admin-1",
    createdAt: new Date("2026-12-08T10:00:00Z"),
    updatedAt: new Date("2026-12-08T10:00:00Z"),
    ...overrides,
  };
}

beforeEach(() => {
  [selectMock, insertMock, updateMock, deleteMock].forEach((m) =>
    m.mockReset(),
  );
  transactionMock.mockReset();
  transactionMock.mockImplementation(((fn: (tx: unknown) => unknown) =>
    fn(db)) as never);
  [
    findToolByIdMock,
    listAffectedAgentIdsMock,
    rowToViewMock,
    adminListAgentsMock,
  ].forEach((m) => m.mockReset());
  vi.mocked(logger.info).mockClear();
  vi.mocked(logger.error).mockClear();
});

describe("createMcpTool 创建", () => {
  it("重名预检命中:拒绝输入无效且不落库", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({ limit: () => Promise.resolve([{ id: "t" }]) }),
      }),
    } as never);

    await expect(
      createMcpTool(
        {
          name: "日历查询",
          description: "",
          isTeamDeveloped: false,
          connectionConfig: { transport: "stdio", command: "docker" },
        },
        "admin-1",
      ),
    ).rejects.toMatchObject({ code: API_ERROR.INVALID_INPUT });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("创建落库:载荷全量显式且默认禁用,行折算视图返回", async () => {
    const row = toolRow({
      id: "tool-new",
      category: "mcp",
      key: null,
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      enabled: false,
      isTeamDeveloped: false,
      connectionConfig: { transport: "stdio", command: "docker" },
      ownerId: "admin-1",
    });
    const input = {
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      connectionConfig: { transport: "stdio", command: "docker" } as const,
    };
    const valuesMock = vi.fn(() => ({
      returning: () => Promise.resolve([row]),
    }));
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    } as never);
    insertMock.mockReturnValueOnce({ values: valuesMock } as never);
    const view = { id: "tool-new", name: "代码运行器" };
    rowToViewMock.mockReturnValueOnce(view as never);

    const result = await createMcpTool(input, "admin-1");

    expect(result).toEqual(view);
    const projection = selectMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(projection.id).toBe(tool.id);
    expect(valuesMock).toHaveBeenCalledWith({
      category: "mcp",
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      isTeamDeveloped: false,
      connectionConfig: { transport: "stdio", command: "docker" },
      ownerId: "admin-1",
      enabled: false,
    });
    expect(rowToViewMock).toHaveBeenCalledWith(row);
  });
});

describe("updateTool 编辑", () => {
  it("行未命中:拒绝缺失码且不落库", async () => {
    findToolByIdMock.mockResolvedValueOnce(undefined);

    await expect(updateTool("nope", { name: "改名" })).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("部分更新:缺省字段回退行值合并进 set", async () => {
    const row = toolRow({});
    const updated = toolRow({ name: "改名" });
    findToolByIdMock.mockResolvedValueOnce(row);
    const setMock = vi.fn(() => ({
      where: () => ({ returning: () => Promise.resolve([updated]) }),
    }));
    updateMock.mockReturnValueOnce({ set: setMock } as never);
    const view = { id: "tool-1", name: "改名" };
    rowToViewMock.mockReturnValueOnce(view as never);

    const result = await updateTool("tool-1", { name: "改名" });

    expect(result).toEqual(view);
    expect(setMock).toHaveBeenCalledWith({
      name: "改名",
      description: "查询用户日历空闲时段",
      isTeamDeveloped: false,
      connectionConfig: null,
      updatedAt: expect.any(Date),
    });
  });

  it("全量更新:set 逐字段取入参值", async () => {
    const row = toolRow({});
    const updated = toolRow({ name: "新名", enabled: false });
    findToolByIdMock.mockResolvedValueOnce(row);
    const setMock = vi.fn(() => ({
      where: () => ({ returning: () => Promise.resolve([updated]) }),
    }));
    updateMock.mockReturnValueOnce({ set: setMock } as never);
    rowToViewMock.mockReturnValueOnce({ id: "tool-1" } as never);
    const connectionConfig = { transport: "stdio", command: "docker" } as const;

    await updateTool("tool-1", {
      name: "新名",
      description: "新描述",
      isTeamDeveloped: true,
      connectionConfig,
    });

    expect(setMock).toHaveBeenCalledWith({
      name: "新名",
      description: "新描述",
      isTeamDeveloped: true,
      connectionConfig,
      updatedAt: expect.any(Date),
    });
  });
});

describe("setToolState 启停", () => {
  it("启用:行锁直置 enabled=true 并留痕无受影响名单", async () => {
    const row = toolRow({});
    const enabled = toolRow({ enabled: true });
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({ for: vi.fn(() => Promise.resolve([row])) }),
      }),
    } as never);
    const setMock = vi.fn(() => ({
      where: () => ({ returning: () => Promise.resolve([enabled]) }),
    }));
    updateMock.mockReturnValueOnce({ set: setMock } as never);
    rowToViewMock.mockReturnValueOnce({ id: "tool-1" } as never);

    const result = await setToolState(
      "tool-1",
      { enabled: true, confirmKick: false },
      "admin-1",
    );

    expect(result).toEqual({ id: "tool-1" });
    expect(setMock).toHaveBeenCalledWith({
      enabled: true,
      updatedAt: expect.any(Date),
    });
    expect(deleteMock).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      {
        operatorId: "admin-1",
        toolId: "tool-1",
        toolName: "日历查询",
        affectedAgentIds: [],
      },
      "工具启用",
    );
  });

  it("行锁指向 tool 表且加 for(update) 行锁", async () => {
    const row = toolRow({});
    const forMock = vi.fn(() => Promise.resolve([row]));
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ for: forMock }) }),
    } as never);
    updateMock.mockReturnValueOnce({
      set: () => ({
        where: () => ({ returning: () => Promise.resolve([row]) }),
      }),
    } as never);
    rowToViewMock.mockReturnValueOnce({ id: "tool-1" } as never);

    await setToolState(
      "tool-1",
      { enabled: true, confirmKick: false },
      "admin-1",
    );

    expect(forMock).toHaveBeenCalledWith("update");
  });

  it("行未命中:事务内拒绝缺失码", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ for: () => Promise.resolve([]) }) }),
    } as never);

    await expect(
      setToolState("nope", { enabled: true, confirmKick: false }, "admin-1"),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });

  it("禁用有绑定未确认:拒绝踢出确认码,不删关联不置位", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          for: () => Promise.resolve([toolRow({ enabled: false })]),
        }),
      }),
    } as never);
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => Promise.resolve([{ agentId: "agt-1" }]) }),
    } as never);

    await expect(
      setToolState("tool-1", { enabled: false, confirmKick: false }, "admin-1"),
    ).rejects.toMatchObject({ code: AI_ERROR.TOOL_KICK_REQUIRED });
    expect(deleteMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("禁用携带确认:同事务删关联后置 enabled=false,留痕受影响名单", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          for: () => Promise.resolve([toolRow({ enabled: false })]),
        }),
      }),
    } as never);
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () =>
          Promise.resolve([{ agentId: "agt-1" }, { agentId: "agt-2" }]),
      }),
    } as never);
    const deleteWhereMock = vi.fn(() => Promise.resolve(undefined));
    deleteMock.mockReturnValueOnce({ where: deleteWhereMock } as never);
    const setMock = vi.fn(() => ({
      where: () => ({
        returning: () => Promise.resolve([toolRow({ enabled: false })]),
      }),
    }));
    updateMock.mockReturnValueOnce({ set: setMock } as never);
    rowToViewMock.mockReturnValueOnce({ id: "tool-1" } as never);

    const result = await setToolState(
      "tool-1",
      { enabled: false, confirmKick: true },
      "admin-1",
    );

    expect(result).toEqual({ id: "tool-1" });
    expect(deleteWhereMock).toHaveBeenCalledTimes(1);
    expect(setMock).toHaveBeenCalledWith({
      enabled: false,
      updatedAt: expect.any(Date),
    });
    const affectedProjection = selectMock.mock.calls[1]?.[0] as Record<
      string,
      unknown
    >;
    expect(affectedProjection.agentId).toBe(agentToolBinding.agentId);
    expect(logger.info).toHaveBeenCalledWith(
      {
        operatorId: "admin-1",
        toolId: "tool-1",
        toolName: "日历查询",
        affectedAgentIds: ["agt-1", "agt-2"],
      },
      "工具禁用(踢出)",
    );
  });

  it("禁用无绑定直置:删除关联仍执行(幂等),无确认也放行", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          for: () => Promise.resolve([toolRow({ enabled: false })]),
        }),
      }),
    } as never);
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => Promise.resolve([]) }),
    } as never);
    const deleteWhereMock = vi.fn(() => Promise.resolve(undefined));
    deleteMock.mockReturnValueOnce({ where: deleteWhereMock } as never);
    updateMock.mockReturnValueOnce({
      set: () => ({
        where: () => ({
          returning: () => Promise.resolve([toolRow({ enabled: false })]),
        }),
      }),
    } as never);
    rowToViewMock.mockReturnValueOnce({ id: "tool-1" } as never);

    const result = await setToolState(
      "tool-1",
      { enabled: false, confirmKick: false },
      "admin-1",
    );

    expect(result).toEqual({ id: "tool-1" });
    expect(deleteWhereMock).toHaveBeenCalledTimes(1);
  });
});

describe("updateAgentTools 工具集整组替换", () => {
  it("行锁指向 tool 表且逐 id 加 for(update) 行锁", async () => {
    const forMock = vi.fn(() =>
      Promise.resolve([{ id: "tool-1", enabled: true, toolGroupKey: null }]),
    );
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ for: forMock }) }),
    } as never);
    deleteMock.mockReturnValueOnce({
      where: () => Promise.resolve(undefined),
    } as never);
    insertMock.mockReturnValueOnce({
      values: () => Promise.resolve(undefined),
    } as never);

    await updateAgentTools("agt-1", { toolIds: ["tool-1"] }, "admin-1");

    expect(forMock).toHaveBeenCalledWith("update");
  });

  it("工具缺失:拒绝 TOOL_MISSING,不写绑定", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ for: () => Promise.resolve([]) }) }),
    } as never);

    await expect(
      updateAgentTools("agt-1", { toolIds: ["nope"] }, "admin-1"),
    ).rejects.toMatchObject({ code: AI_ERROR.TOOL_MISSING });
    expect(insertMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("工具未启用:拒绝 TOOL_DISABLED(启用门控 DB 层校验)", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          for: () => Promise.resolve([{ id: "tool-1", enabled: false }]),
        }),
      }),
    } as never);

    await expect(
      updateAgentTools("agt-1", { toolIds: ["tool-1"] }, "admin-1"),
    ).rejects.toMatchObject({ code: AI_ERROR.TOOL_DISABLED });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("空工具集:只清旧绑定不写新绑定", async () => {
    const deleteWhereMock = vi.fn(() => Promise.resolve(undefined));
    deleteMock.mockReturnValueOnce({ where: deleteWhereMock } as never);

    await updateAgentTools("agt-1", { toolIds: [] }, "admin-1");

    expect(deleteWhereMock).toHaveBeenCalledTimes(1);
    expect(insertMock).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      { operatorId: "admin-1", agentId: "agt-1", toolIds: [] },
      "agent 工具集替换",
    );
  });

  it("重复 id 去重:锁与写入按去重后清单执行", async () => {
    const forMock = vi.fn(() =>
      Promise.resolve([{ id: "tool-1", enabled: true, toolGroupKey: null }]),
    );
    selectMock.mockReturnValueOnce({
      from: () => ({ where: () => ({ for: forMock }) }),
    } as never);
    deleteMock.mockReturnValueOnce({
      where: () => Promise.resolve(undefined),
    } as never);
    const valuesMock = vi.fn(() => Promise.resolve(undefined));
    insertMock.mockReturnValueOnce({ values: valuesMock } as never);

    await updateAgentTools(
      "agt-1",
      { toolIds: ["tool-1", "tool-1"] },
      "admin-1",
    );

    expect(forMock).toHaveBeenCalledTimes(1);
    expect(valuesMock).toHaveBeenCalledWith([
      { agentId: "agt-1", toolId: "tool-1" },
    ]);
    expect(logger.info).toHaveBeenCalledWith(
      { operatorId: "admin-1", agentId: "agt-1", toolIds: ["tool-1"] },
      "agent 工具集替换",
    );
  });

  it("多工具整组替换:删旧绑定后逐对写入新绑定", async () => {
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          for: () =>
            Promise.resolve([
              { id: "tool-1", enabled: true, toolGroupKey: null },
            ]),
        }),
      }),
    } as never);
    selectMock.mockReturnValueOnce({
      from: () => ({
        where: () => ({
          for: () =>
            Promise.resolve([
              { id: "tool-2", enabled: true, toolGroupKey: null },
            ]),
        }),
      }),
    } as never);
    const deleteWhereMock = vi.fn(() => Promise.resolve(undefined));
    deleteMock.mockReturnValueOnce({ where: deleteWhereMock } as never);
    const valuesMock = vi.fn(() => Promise.resolve(undefined));
    insertMock.mockReturnValueOnce({ values: valuesMock } as never);

    await updateAgentTools(
      "agt-1",
      { toolIds: ["tool-1", "tool-2"] },
      "admin-1",
    );

    expect(deleteWhereMock).toHaveBeenCalledTimes(1);
    const lockProjection = selectMock.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(lockProjection.id).toBe(tool.id);
    expect(lockProjection.enabled).toBe(tool.enabled);
    expect(valuesMock).toHaveBeenCalledWith([
      { agentId: "agt-1", toolId: "tool-1" },
      { agentId: "agt-1", toolId: "tool-2" },
    ]);
    expect(logger.info).toHaveBeenCalledWith(
      {
        operatorId: "admin-1",
        agentId: "agt-1",
        toolIds: ["tool-1", "tool-2"],
      },
      "agent 工具集替换",
    );
  });
});

describe("listAffectedAgents 受影响名单", () => {
  it("工具行未命中:拒绝缺失码", async () => {
    findToolByIdMock.mockResolvedValueOnce(undefined);

    await expect(listAffectedAgents("nope", "a=b")).rejects.toMatchObject({
      code: API_ERROR.NOT_FOUND,
    });
  });

  it("名单补全:绑定 agentId 经框架端点补名,残留绑定以 id 兜底", async () => {
    findToolByIdMock.mockResolvedValueOnce(toolRow({}));
    listAffectedAgentIdsMock.mockResolvedValueOnce(["agt-1", "agt-gone"]);
    adminListAgentsMock.mockResolvedValueOnce([
      { id: "agt-1", name: "示例 agent 甲" },
    ] as never);

    const result = await listAffectedAgents("tool-1", "a=b");

    expect(result).toEqual({
      agents: [
        { agentId: "agt-1", agentName: "示例 agent 甲" },
        { agentId: "agt-gone", agentName: "agt-gone" },
      ],
    });
    expect(adminListAgentsMock).toHaveBeenCalledWith("a=b");
  });
});
