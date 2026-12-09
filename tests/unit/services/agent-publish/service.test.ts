/**
 * 发布域写路径服务单测(src/services/agent-publish/service):桩接相邻层
 * (@/common/db、@/services/agent-publish/queries、@/ai/agent-client、
 * @/common/logger),证存在性校验与 upsert 幂等、创建链初始化、删除链
 * 清理、用户侧清单读取侧过滤;事务与落库真值归接口轨真依赖直调。
 * 预期运行结果全红(服务体为骨架占位),等待实现落地。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { adminListAgents, listAgents } from "@/ai/agent-client";
import { AI_ERROR } from "@/ai/error";
import { db } from "@/common/db";
import { API_ERROR, ApiError } from "@/common/error";
import { listAgentPublishStates } from "@/services/agent-publish/queries";
import type { AdminAgentSummary } from "@/ai/agent-client";
import {
  deleteAgentPublishState,
  initAgentPublishState,
  listVisibleAgents,
  setAgentPublishState,
} from "@/services/agent-publish/service";

vi.mock("@/common/db", () => ({
  db: {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    transaction: vi.fn(),
  },
}));
vi.mock("@/services/agent-publish/queries", () => ({
  listAgentPublishStates: vi.fn(),
}));
vi.mock("@/ai/agent-client", () => ({
  adminListAgents: vi.fn(),
  listAgents: vi.fn(),
}));
vi.mock("@/common/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const selectMock = vi.mocked(db.select);
const insertMock = vi.mocked(db.insert);
const deleteMock = vi.mocked(db.delete);
const listAgentPublishStatesMock = vi.mocked(listAgentPublishStates);
const adminListAgentsMock = vi.mocked(adminListAgents);
const listAgentsMock = vi.mocked(listAgents);

beforeEach(() => {
  [selectMock, insertMock, deleteMock].forEach((m) => m.mockReset());
  listAgentPublishStatesMock.mockReset();
  adminListAgentsMock.mockReset();
  listAgentsMock.mockReset();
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
    adminListAgentsMock.mockResolvedValue([]);
    // TODO 断言预留:桩接 insert 链式返回后,断言 upsert 载荷
    //   { agentId: "agt-1", published: true } 与 onConflictDoUpdate 目标,
    //   以及 logger.info 携 { operatorId: "admin-1", agentId: "agt-1", published: true }
    await expect(
      setAgentPublishState("agt-1", true, "admin-1", "cookie"),
    ).rejects.toThrow();
  });

  it("重复发布同值幂等无效果(二次调用同载荷,状态不翻转)", async () => {
    // TODO 断言预留:两次 setAgentPublishState("agt-1", true, …) 后
    //   upsert 载荷逐字相同,无 delete/update 分支介入
    await expect(
      setAgentPublishState("agt-1", true, "admin-1", "cookie"),
    ).rejects.toThrow();
  });
});

describe("initAgentPublishState 创建链初始化", () => {
  it("新建平台级角色显式插入未发布行", async () => {
    // TODO 断言预留:insert 载荷 { agentId: "agt-new", published: false }
    await expect(initAgentPublishState("agt-new")).rejects.toThrow();
  });
});

describe("deleteAgentPublishState 删除链清理", () => {
  it("按 agentId 删除发布行", async () => {
    // TODO 断言预留:delete 链 where agentPublishState.agentId === "agt-1"
    await expect(deleteAgentPublishState("agt-1")).rejects.toThrow();
  });
});

describe("listVisibleAgents 用户侧过滤", () => {
  it("未发布(行存在且 false)的 agent 不进角色列表", async () => {
    listAgentsMock.mockResolvedValue([
      { id: "agt-1", name: "已发布甲", createdAt: "2026-12-09T10:00:00" },
      { id: "agt-2", name: "未发布乙", createdAt: "2026-12-09T10:00:00" },
    ]);
    listAgentPublishStatesMock.mockResolvedValue([
      { agentId: "agt-2", published: false },
    ]);

    const visible = await listVisibleAgents("cookie");

    expect(visible.map((agent) => agent.id)).toEqual(["agt-1"]);
  });

  it("缺行(存量)agent 保留(缺行语义为已发布)", async () => {
    listAgentsMock.mockResolvedValue([
      { id: "agt-legacy", name: "存量角色", createdAt: "2026-12-01T10:00:00" },
    ]);
    listAgentPublishStatesMock.mockResolvedValue([]);

    const visible = await listVisibleAgents("cookie");

    expect(visible.map((agent) => agent.id)).toEqual(["agt-legacy"]);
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

describe("错误词汇(对齐锁定)", () => {
  it("缺失与禁止访问码为契约字面值", () => {
    expect(API_ERROR.NOT_FOUND).toBe("NOT_FOUND");
    expect(new ApiError(AI_ERROR.AGENT_MISSING).code).toBe(
      AI_ERROR.AGENT_MISSING,
    );
  });
});
