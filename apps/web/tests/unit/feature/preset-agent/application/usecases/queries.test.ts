/**
 * 预定义域读用例单测(application/usecases/queries):桩接 db select 链与
 * 定义来源(parsePresetRegistry),证清单合并视图(added/agentId,保定义
 * 顺序)、登记表 agentId 索引与预定义身份判定;接口轨真 PG 直证归
 * tests/endpoint(AXY-50 编码期补,CI 覆盖率门禁所需,断言意图与接口轨
 * 契约一致)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";

const { selectMock, parseMock } = vi.hoisted(() => ({
  selectMock: vi.fn(),
  parseMock: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: { select: selectMock },
}));
vi.mock("@/feature/preset-agent/domain/preset-registry", () => ({
  parsePresetRegistry: parseMock,
}));

import {
  listPresetAgents,
  listPresetRegistryAgentIds,
  listPresetRegistryEntries,
} from "@/feature/preset-agent/application/usecases/queries";

const HELPER_DEF = {
  presetId: "helper-agent",
  name: "学习助手",
  description: "说明",
};

beforeEach(() => {
  selectMock.mockReset();
  parseMock.mockReset();
});

/** 桩定 select().from().where() 链尾返回行(带 where 的读)。 */
function stubSelectRows(rows: Array<Record<string, unknown>>): void {
  selectMock.mockReturnValue({
    from: vi.fn(() => ({
      where: vi.fn().mockResolvedValue(rows),
    })),
  } as never);
}

describe("listPresetAgents 清单合并读", () => {
  it("文件清单×登记行合并出 added/agentId 视图且保定义顺序", async () => {
    parseMock.mockReturnValue({
      presets: [
        HELPER_DEF,
        { presetId: "second", name: "乙", description: "d" },
      ],
      invalid: [],
    });
    stubSelectRows([
      { presetId: "second", userId: "admin-1", agentId: "agt-2" },
    ]);

    const views = await listPresetAgents("admin-1");

    expect(views).toEqual([
      {
        presetId: "helper-agent",
        name: "学习助手",
        description: "说明",
        added: false,
      },
      {
        presetId: "second",
        name: "乙",
        description: "d",
        added: true,
        agentId: "agt-2",
      },
    ]);
  });

  it("登记行按属主过滤:他人在册行不判已添加", async () => {
    parseMock.mockReturnValue({ presets: [HELPER_DEF], invalid: [] });
    stubSelectRows([]);

    const views = await listPresetAgents("admin-1");

    expect(views).toHaveLength(1);
    expect(views[0]?.added).toBe(false);
  });

  it("清单透出定义提供的 systemPrompt 与 chatConfig", async () => {
    parseMock.mockReturnValue({
      presets: [
        {
          ...HELPER_DEF,
          systemPrompt: "定义提示词",
          chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
        },
      ],
      invalid: [],
    });
    stubSelectRows([]);

    const views = await listPresetAgents("admin-1");

    expect(views[0]?.systemPrompt).toBe("定义提示词");
    expect(views[0]?.chatConfig).toEqual(AGENT_CHAT_CONFIG_DEFAULTS);
  });
});

describe("listPresetRegistryAgentIds 登记索引", () => {
  it("回登记表全部 agentId(无 where 链)", async () => {
    const fromMock = vi
      .fn()
      .mockResolvedValue([{ agentId: "agt-1" }, { agentId: "agt-2" }]);
    selectMock.mockReturnValue({ from: fromMock } as never);

    await expect(listPresetRegistryAgentIds()).resolves.toEqual([
      "agt-1",
      "agt-2",
    ]);
  });
});

describe("listPresetRegistryEntries 登记映射读", () => {
  it("回登记表 presetId/userId/agentId 映射行(无 where 链)", async () => {
    const rows = [
      { presetId: "helper-agent", userId: "admin-1", agentId: "agt-1" },
      { presetId: "second-agent", userId: "admin-1", agentId: "agt-2" },
    ];
    const fromMock = vi.fn().mockResolvedValue(rows);
    selectMock.mockReturnValue({ from: fromMock } as never);

    await expect(listPresetRegistryEntries()).resolves.toEqual(rows);
  });

  it("按 presetId/userId/agentId 投影列读取", async () => {
    const fromMock = vi.fn().mockResolvedValue([]);
    selectMock.mockReturnValue({ from: fromMock } as never);

    await listPresetRegistryEntries();

    expect(selectMock).toHaveBeenCalledWith({
      presetId: expect.anything(),
      userId: expect.anything(),
      agentId: expect.anything(),
    });
  });
});
