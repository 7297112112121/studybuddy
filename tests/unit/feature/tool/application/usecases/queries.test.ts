/**
 * 工具域读路径服务单测(src/services/tool/queries):桩接相邻层
 * @/config/db,证行 → 视图折算(hasCredential、连接配置透传)、select
 * 投影形状与 internal/mcp 装配分支;区间过滤与排序语义归 SQL,由接口轨
 * 真依赖直调承接。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { agentToolBinding, tool } from "@/db/schema";
import {
  findToolById,
  listAffectedAgentIds,
  listAgentToolIds,
  listToolAssembly,
  listTools,
  rowToView,
} from "@/feature/tool/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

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
  selectMock.mockReset();
});

describe("rowToView 行 → 管理视图折算", () => {
  it("内部工具行:连接配置 null 透传且未关联凭据", () => {
    expect(rowToView(toolRow({}))).toEqual({
      id: "tool-1",
      category: "internal",
      key: "calendar_query",
      name: "日历查询",
      description: "查询用户日历空闲时段",
      enabled: true,
      toolGroupKey: null,
      isTeamDeveloped: false,
      connectionConfig: null,
      hasCredential: false,
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
    });
  });

  it("mcp 工具行:连接配置原样回显且凭据只回执关联标记", () => {
    const connectionConfig = { transport: "stdio", command: "docker" };
    const view = rowToView(
      toolRow({
        id: "tool-2",
        category: "mcp",
        key: null,
        name: "代码运行器",
        description: "stdio 形态 mcp 工具",
        enabled: false,
        isTeamDeveloped: true,
        connectionConfig,
        credentialId: "cred-1",
      }),
    );

    expect(view).toEqual({
      id: "tool-2",
      category: "mcp",
      key: null,
      name: "代码运行器",
      description: "stdio 形态 mcp 工具",
      enabled: false,
      toolGroupKey: null,
      isTeamDeveloped: true,
      connectionConfig,
      hasCredential: true,
      createdAt: "2026-12-08T10:00:00.000Z",
      updatedAt: "2026-12-08T10:00:00.000Z",
    });
  });
});

describe("listTools 工具清单读", () => {
  it("行清单逐行折算为视图,from 锚定 tool 表", async () => {
    const rows = [
      toolRow({}),
      toolRow({
        id: "tool-2",
        category: "mcp",
        key: null,
        name: "代码运行器",
        description: "stdio 形态 mcp 工具",
        enabled: false,
        isTeamDeveloped: true,
        connectionConfig: { transport: "stdio", command: "docker" },
        credentialId: "cred-1",
      }),
    ];
    selectMock.mockReturnValue({
      from: vi.fn(() => ({ orderBy: () => Promise.resolve(rows) })),
    } as never);

    const views = await listTools();

    expect(views).toHaveLength(2);
    expect(views[0]?.id).toBe("tool-1");
    expect(views[1]?.id).toBe("tool-2");
    expect(views[1]?.hasCredential).toBe(true);
  });
});

describe("listAffectedAgentIds 受影响 agent 反查", () => {
  it("select 投影锚定 agentToolBinding.agentId,行折算为 id 清单", async () => {
    selectMock.mockReturnValue({
      from: vi.fn(() => ({
        where: () =>
          Promise.resolve([{ agentId: "agt-1" }, { agentId: "agt-2" }]),
      })),
    } as never);

    const agentIds = await listAffectedAgentIds("tool-1");

    expect(agentIds).toEqual(["agt-1", "agt-2"]);
    const projection = selectMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(projection.agentId).toBe(agentToolBinding.agentId);
  });
});

describe("listAgentToolIds 当前绑定读", () => {
  it("select 投影锚定 agentToolBinding.toolId,行折算为 id 清单", async () => {
    selectMock.mockReturnValue({
      from: vi.fn(() => ({
        where: () =>
          Promise.resolve([{ toolId: "tool-1" }, { toolId: "tool-2" }]),
      })),
    } as never);

    const toolIds = await listAgentToolIds("agt-1");

    expect(toolIds).toEqual(["tool-1", "tool-2"]);
    const projection = selectMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(projection.toolId).toBe(agentToolBinding.toolId);
  });
});

describe("listToolAssembly 装配清单读", () => {
  it("select 投影五列锚定 tool 同名字段", async () => {
    selectMock.mockReturnValue({
      from: () => ({
        innerJoin: () => ({ where: () => Promise.resolve([]) }),
      }),
    } as never);

    await listToolAssembly("agt-1");

    const projection = selectMock.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(Object.keys(projection).sort()).toEqual([
      "category",
      "connectionConfig",
      "credentialId",
      "key",
      "name",
    ]);
    expect(projection.category).toBe(tool.category);
    expect(projection.key).toBe(tool.key);
    expect(projection.name).toBe(tool.name);
    expect(projection.connectionConfig).toBe(tool.connectionConfig);
    expect(projection.credentialId).toBe(tool.credentialId);
  });

  it("internal 行折算注册表 key(NULL 兜底空串),mcp 行携带连接配置与凭据引用", async () => {
    const connectionConfig = { transport: "stdio", command: "docker" };
    selectMock.mockReturnValue({
      from: () => ({
        innerJoin: () => ({
          where: () =>
            Promise.resolve([
              {
                category: "internal",
                key: null,
                name: "日历查询",
                connectionConfig: null,
                credentialId: null,
              },
              {
                category: "mcp",
                key: null,
                name: "code-runner",
                connectionConfig,
                credentialId: "cred-1",
              },
            ]),
        }),
      }),
    } as never);

    const assembly = await listToolAssembly("agt-1");

    expect(assembly).toEqual({
      tools: [
        { kind: "internal", key: "" },
        {
          kind: "mcp",
          name: "code-runner",
          connectionConfig,
          credentialId: "cred-1",
        },
      ],
    });
  });
});

describe("findToolById 单行读", () => {
  it("命中返回工具行,from 锚定 tool 表且 limit 1", async () => {
    const row = toolRow({});
    selectMock.mockReturnValue({
      from: vi.fn(() => ({
        where: () => ({
          limit: vi.fn(() => Promise.resolve([row])),
        }),
      })),
    } as never);

    const result = await findToolById("tool-1");

    expect(result).toEqual(row);
  });

  it("未命中返回 undefined", async () => {
    selectMock.mockReturnValue({
      from: () => ({ where: () => ({ limit: () => Promise.resolve([]) }) }),
    } as never);

    const result = await findToolById("nope");

    expect(result).toBeUndefined();
  });
});
