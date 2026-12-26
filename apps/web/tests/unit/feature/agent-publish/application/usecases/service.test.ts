/**
 * 发布域写路径服务单测(src/services/agent-publish/service):桩接相邻层
 * (@/config/db、@/agent-publish/application/usecases/queries、@/share/ai/agent-client、
 * @/config/logger),证存在性校验与 upsert 幂等、创建链初始化、删除链
 * 清理、用户侧清单读取侧过滤;事务与落库真值归接口轨真依赖直调。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { eq } from "drizzle-orm";

import { adminListAgents, listAgents } from "@/share/ai/agent-client";
import { AI_ERROR } from "@/share/ai/error";
import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { agentPublishState } from "@/db/schema";
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { getAgentModelConfig } from "@/feature/model-config/application/usecases/queries";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import {
  deleteAgentPublishState,
  initAgentPublishState,
  listVisibleAgents,
  setAgentMemoryEnabled,
  setAgentPublishState,
} from "@/feature/agent-publish/application/usecases/service";

vi.mock("@/config/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));
vi.mock("@/feature/agent-publish/application/usecases/queries", () => ({
  listAgentPublishStates: vi.fn(),
}));
vi.mock("@/feature/model-config/application/usecases/queries", () => ({
  getAgentModelConfig: vi.fn(),
}));
vi.mock("@/share/ai/agent-client", () => ({
  adminListAgents: vi.fn(),
  listAgents: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const insertMock = vi.mocked(db.insert);
const updateMock = vi.mocked(db.update);
const deleteMock = vi.mocked(db.delete);
const listAgentPublishStatesMock = vi.mocked(listAgentPublishStates);
const getAgentModelConfigMock = vi.mocked(getAgentModelConfig);
const adminListAgentsMock = vi.mocked(adminListAgents);
const listAgentsMock = vi.mocked(listAgents);

/** 存在性校验命中的管理端 agent 清单桩行。 */
const EXISTING_AGENT: AdminAgentSummary = {
  id: "agt-1",
  name: "角色甲",
  systemPrompt: "",
  createdAt: "2026-12-09T10:00:00",
  editable: true,
  // 本组用例断言目标为存在性判定,chatConfig 形状与判定无关,空壳占位
  chatConfig: {} as AdminAgentSummary["chatConfig"],
};

/** 桩定 insert 链:values/onConflictDoUpdate 暴露为可观测 mock,链尾恒已决。 */
function stubInsert(): {
  valuesMock: ReturnType<typeof vi.fn>;
  conflictMock: ReturnType<typeof vi.fn>;
} {
  const conflictMock = vi.fn().mockResolvedValue(undefined);
  const valuesMock = vi.fn(() => ({ onConflictDoUpdate: conflictMock }));
  insertMock.mockReturnValue({ values: valuesMock } as never);
  return { valuesMock, conflictMock };
}

/** 桩定 delete 链:where 暴露为可观测 mock,链尾恒已决。 */
function stubDelete(): { whereMock: ReturnType<typeof vi.fn> } {
  const whereMock = vi.fn().mockResolvedValue(undefined);
  deleteMock.mockReturnValue({ where: whereMock } as never);
  return { whereMock };
}

beforeEach(() => {
  [selectMock, insertMock, updateMock, deleteMock].forEach((m) =>
    m.mockReset(),
  );
  listAgentPublishStatesMock.mockReset();
  adminListAgentsMock.mockReset();
  listAgentsMock.mockReset();
  getAgentModelConfigMock.mockReset();
  vi.mocked(logger.info).mockReset();
});

describe("setAgentPublishState 发布转换", () => {
  it("发布不存在的 agent 归一缺失(AGENT_MISSING)且不落库", async () => {
    adminListAgentsMock.mockResolvedValue([
      {
        id: "agt-other",
        name: "其他",
        systemPrompt: "",
        createdAt: "2026-12-09T10:00:00",
        editable: true,
        // 本例断言目标为存在性判定,chatConfig 形状与判定无关,空壳占位
        chatConfig: {} as AdminAgentSummary["chatConfig"],
      },
    ]);

    await expect(
      setAgentPublishState("agt-1", true, "admin-1", "cookie"),
    ).rejects.toMatchObject({ code: AI_ERROR.AGENT_MISSING });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("发布存在的 agent 写入目标发布态并留痕(操作者、对象、结果)", async () => {
    const { valuesMock, conflictMock } = stubInsert();
    adminListAgentsMock.mockResolvedValue([EXISTING_AGENT]);

    await expect(
      setAgentPublishState("agt-1", true, "admin-1", "cookie"),
    ).resolves.toBeUndefined();

    expect(valuesMock.mock.calls[0]?.[0]).toEqual({
      agentId: "agt-1",
      published: true,
    });
    expect(conflictMock.mock.calls[0]?.[0]).toEqual({
      target: agentPublishState.agentId,
      set: { published: true, updatedAt: expect.any(Date) },
    });
    expect(logger.info).toHaveBeenCalledWith(
      { operatorId: "admin-1", agentId: "agt-1", published: true },
      "agent 发布状态变更",
    );
  });

  it("发布未绑定模型的 agent 归一模型缺失(MODEL_MISSING,BR-4)且不落库", async () => {
    adminListAgentsMock.mockResolvedValue([EXISTING_AGENT]);
    getAgentModelConfigMock.mockResolvedValue(null);

    await expect(
      setAgentPublishState("agt-1", true, "admin-1", "cookie"),
    ).rejects.toMatchObject({ code: AI_ERROR.MODEL_MISSING });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("发布已绑定模型的 agent 正常转换(BR-4 通过臂)", async () => {
    const { valuesMock } = stubInsert();
    adminListAgentsMock.mockResolvedValue([EXISTING_AGENT]);
    getAgentModelConfigMock.mockResolvedValue({
      id: "cfg-1",
      name: "配置甲",
      providerType: "openai",
      model: "gpt-test",
      baseUrl: null,
      contextLimit: null,
      credentialId: "cred-1",
      createdAt: "2026-12-09T10:00:00",
      updatedAt: "2026-12-09T10:00:00",
    });

    await expect(
      setAgentPublishState("agt-1", true, "admin-1", "cookie"),
    ).resolves.toBeUndefined();
    expect(valuesMock).toHaveBeenCalled();
  });

  it("取消发布不校验模型绑定(撤下无前置,缺绑定亦可撤)", async () => {
    const { valuesMock } = stubInsert();
    adminListAgentsMock.mockResolvedValue([EXISTING_AGENT]);
    getAgentModelConfigMock.mockResolvedValue(null);

    await expect(
      setAgentPublishState("agt-1", false, "admin-1", "cookie"),
    ).resolves.toBeUndefined();
    expect(valuesMock).toHaveBeenCalled();
  });

  it("重复发布同值幂等无效果(二次调用同载荷,状态不翻转)", async () => {
    const { valuesMock, conflictMock } = stubInsert();
    adminListAgentsMock.mockResolvedValue([EXISTING_AGENT]);

    await setAgentPublishState("agt-1", true, "admin-1", "cookie");
    await setAgentPublishState("agt-1", true, "admin-1", "cookie");

    expect(valuesMock).toHaveBeenCalledTimes(2);
    expect(valuesMock.mock.calls[0]).toEqual(valuesMock.mock.calls[1]);
    expect(conflictMock).toHaveBeenCalledTimes(2);
    expect(updateMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });
});

describe("initAgentPublishState 创建链初始化", () => {
  it("新建 agent 显式插入未发布行(AXY-31 默认不可见,BR-2)", async () => {
    const { valuesMock, conflictMock } = stubInsert();

    await expect(initAgentPublishState("agt-new")).resolves.toBeUndefined();

    expect(valuesMock.mock.calls[0]?.[0]).toEqual({
      agentId: "agt-new",
      published: false,
    });
    expect(conflictMock).not.toHaveBeenCalled();
  });
});

describe("deleteAgentPublishState 删除链清理", () => {
  it("按 agentId 删除发布行", async () => {
    const { whereMock } = stubDelete();

    await expect(deleteAgentPublishState("agt-1")).resolves.toBeUndefined();

    expect(deleteMock).toHaveBeenCalledWith(agentPublishState);
    expect(whereMock.mock.calls[0]?.[0]).toEqual(
      eq(agentPublishState.agentId, "agt-1"),
    );
  });
});

describe("listVisibleAgents 用户侧过滤", () => {
  it("未发布(行存在且 false)的 agent 不进角色列表", async () => {
    listAgentsMock.mockResolvedValue([
      { id: "agt-1", name: "已发布甲", createdAt: "2026-12-09T10:00:00" },
      { id: "agt-2", name: "未发布乙", createdAt: "2026-12-09T10:00:00" },
    ]);
    listAgentPublishStatesMock.mockResolvedValue([
      { agentId: "agt-1", published: true },
      { agentId: "agt-2", published: false },
    ]);

    const visible = await listVisibleAgents("cookie");

    expect(visible.map((agent) => agent.id)).toEqual(["agt-1"]);
  });

  it("缺行 agent 不进列表(AXY-31 语义反转:缺行按未发布,默认不可见)", async () => {
    listAgentsMock.mockResolvedValue([
      { id: "agt-legacy", name: "存量角色", createdAt: "2026-12-01T10:00:00" },
    ]);
    listAgentPublishStatesMock.mockResolvedValue([]);

    const visible = await listVisibleAgents("cookie");

    expect(visible.map((agent) => agent.id)).toEqual([]);
  });

  it("发布态为 true 的 agent 保留", async () => {
    listAgentsMock.mockResolvedValue([
      { id: "agt-1", name: "已发布甲", createdAt: "2026-12-09T10:00:00" },
    ]);
    listAgentPublishStatesMock.mockResolvedValue([
      { agentId: "agt-1", published: true },
    ]);

    const visible = await listVisibleAgents("cookie");

    expect(visible.map((agent) => agent.id)).toEqual(["agt-1"]);
  });
});

describe("setAgentMemoryEnabled 记忆开关落库（AXY-57）", () => {
  it("按 agentId upsert memoryEnabled 且不触碰 published，并留痕", async () => {
    const { valuesMock, conflictMock } = stubInsert();

    await setAgentMemoryEnabled("agt-1", true, "admin-1");

    expect(insertMock).toHaveBeenCalledWith(agentPublishState);
    expect(valuesMock.mock.calls[0]?.[0]).toMatchObject({
      agentId: "agt-1",
      memoryEnabled: true,
    });
    expect(conflictMock.mock.calls[0]?.[0]).toMatchObject({
      target: agentPublishState.agentId,
    });
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        operatorId: "admin-1",
        agentId: "agt-1",
        memoryEnabled: true,
      }),
      expect.any(String),
    );
  });
});

describe("错误词汇(对齐锁定)", () => {
  it("缺失与禁止访问码为契约字面值", () => {
    expect(API_ERROR.NOT_FOUND).toBe("NOT_FOUND");
    expect(new ApiError(AI_ERROR.AGENT_MISSING).code).toBe(
      AI_ERROR.AGENT_MISSING,
    );
  });
});
