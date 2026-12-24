/**
 * 批改绑定服务单测(AXY-51,setGradingBinding/readGradingBindingView):
 * 桩接相邻层(queries、agent-client、db、logger),证 BR-01 入口拒绝、
 * 单行 upsert 载荷与 EV-01 留痕、视图投影(unbound/bound/invalid 与可选
 * 清单合并);落库真值与端点行为归接口轨真依赖直调。预期新例全红(实现
 * 归 plan_and_implement 波次 W1-T3)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { adminListAgents } from "@/share/ai/agent-client";
import { AGENT_PUBLISH_ERROR } from "@/feature/agent-publish/error";
import { ApiError } from "@/config/error";
import { db } from "@/config/db";
import { logger } from "@/config/logger";
import {
  listAgentPublishStates,
  readGradingBindingRow,
} from "@/feature/agent-publish/application/usecases/queries";
import {
  readGradingBindingView,
  setGradingBinding,
} from "@/feature/agent-publish/application/usecases/service";
import type { AdminAgentSummary } from "@/share/ai/agent-client";
import type { GradingBindingRow } from "@/feature/agent-publish/application/usecases/queries";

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
  readGradingBindingRow: vi.fn(),
}));
vi.mock("@/share/ai/agent-client", () => ({
  adminListAgents: vi.fn(),
  listAgents: vi.fn(),
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const insertMock = vi.mocked(db.insert);
const rowMock = vi.mocked(readGradingBindingRow);
const statesMock = vi.mocked(listAgentPublishStates);
const adminListAgentsMock = vi.mocked(adminListAgents);

const PUBLISHED_AGENT: AdminAgentSummary = {
  id: "agt-ok",
  name: "批改助手",
  systemPrompt: "",
  createdAt: "2026-12-18T00:00:00",
  editable: true,
  // 本文件断言目标为存在性/名称投影,chatConfig 形状与判定无关
  chatConfig: {} as AdminAgentSummary["chatConfig"],
};

function rowOf(agentId: string): GradingBindingRow {
  return {
    agentId,
    operatedBy: "admin-1",
    updatedAt: new Date("2026-12-18T00:00:00Z"),
  };
}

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

beforeEach(() => {
  insertMock.mockReset();
  rowMock.mockReset();
  statesMock.mockReset();
  adminListAgentsMock.mockReset();
  statesMock.mockResolvedValue([]);
  vi.mocked(logger.info).mockReset();
});

describe("setGradingBinding 绑定写(BR-01/BR-02/EV-01)", () => {
  it("目标未发布(published=false)拒绝 TARGET_INVALID 且不落库", async () => {
    adminListAgentsMock.mockResolvedValue([PUBLISHED_AGENT]);
    statesMock.mockResolvedValue([{ agentId: "agt-ok", published: false }]);

    await expect(
      setGradingBinding({
        agentId: "agt-ok",
        operatorId: "admin-1",
        cookie: "c",
      }),
    ).rejects.toMatchObject({
      code: AGENT_PUBLISH_ERROR.GRADING_BINDING_TARGET_INVALID,
    });
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("目标不在管理端清单(不存在)拒绝 TARGET_INVALID 且不落库", async () => {
    adminListAgentsMock.mockResolvedValue([]);

    await expect(
      setGradingBinding({
        agentId: "agt-x",
        operatorId: "admin-1",
        cookie: "c",
      }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(insertMock).not.toHaveBeenCalled();
  });

  it("绑定已发布 agent:平台单行 upsert 载荷正确并留痕(EV-01)", async () => {
    const { valuesMock, conflictMock } = stubInsert();
    adminListAgentsMock.mockResolvedValue([PUBLISHED_AGENT]);
    statesMock.mockResolvedValue([{ agentId: "agt-ok", published: true }]);
    rowMock.mockResolvedValue(rowOf("agt-ok"));

    const view = await setGradingBinding({
      agentId: "agt-ok",
      operatorId: "admin-1",
      cookie: "c",
    });

    expect(valuesMock.mock.calls[0]?.[0]).toEqual({
      id: "platform",
      agentId: "agt-ok",
      operatedBy: "admin-1",
    });
    expect(conflictMock).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(
      { operatorId: "admin-1", agentId: "agt-ok" },
      "批改业务绑定变更",
    );
    expect(view.binding).toEqual({
      state: "bound",
      agentId: "agt-ok",
      agentName: "批改助手",
    });
  });
});

describe("readGradingBindingView 视图投影", () => {
  it("无绑定行:unbound,可选清单=清单∩已发布映射名称", async () => {
    adminListAgentsMock.mockResolvedValue([
      PUBLISHED_AGENT,
      { ...PUBLISHED_AGENT, id: "agt-off", name: "下架助手" },
    ]);
    statesMock.mockResolvedValue([
      { agentId: "agt-ok", published: true },
      { agentId: "agt-off", published: false },
    ]);
    rowMock.mockResolvedValue(null);

    const view = await readGradingBindingView("c");

    expect(view).toEqual({
      binding: { state: "unbound" },
      options: [{ agentId: "agt-ok", agentName: "批改助手" }],
    });
  });

  it("绑定行在已发布集合:bound + 名称", async () => {
    adminListAgentsMock.mockResolvedValue([PUBLISHED_AGENT]);
    statesMock.mockResolvedValue([{ agentId: "agt-ok", published: true }]);
    rowMock.mockResolvedValue(rowOf("agt-ok"));

    const view = await readGradingBindingView("c");

    expect(view.binding).toEqual({
      state: "bound",
      agentId: "agt-ok",
      agentName: "批改助手",
    });
  });

  it("绑定行不在已发布集合但清单在:invalid + 名称(推定不回写由接口轨证)", async () => {
    adminListAgentsMock.mockResolvedValue([PUBLISHED_AGENT]);
    statesMock.mockResolvedValue([{ agentId: "agt-ok", published: false }]);
    rowMock.mockResolvedValue(rowOf("agt-ok"));

    const view = await readGradingBindingView("c");

    expect(view.binding).toEqual({
      state: "invalid",
      agentId: "agt-ok",
      agentName: "批改助手",
    });
  });

  it("绑定行指向已删 agent(清单无行):invalid 且名称缺省", async () => {
    adminListAgentsMock.mockResolvedValue([]);
    rowMock.mockResolvedValue(rowOf("agt-gone"));

    const view = await readGradingBindingView("c");

    expect(view.binding).toEqual({ state: "invalid", agentId: "agt-gone" });
  });
});
