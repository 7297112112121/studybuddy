/**
 * 批改执行目标解析单测(AXY-51,resolveGradingTarget):桩接相邻查询层
 * (@/feature/agent-publish/application/usecases/queries、@/feature/model-config/
 * application/usecases/queries),证绑定语义三不可用臂与 bound 装配臂;
 * 落库真值与端点行为归接口轨真依赖直调。预期全红(实现归 product_implement)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  readGradingBindingRow,
  listAgentPublishStates,
} from "@/feature/agent-publish/application/usecases/queries";
import { getAgentModelConfig } from "@/feature/model-config/application/usecases/queries";
import { resolveGradingTarget } from "@/feature/agent-publish/application/usecases/service";
import type { ModelConfigView } from "@/feature/model-config/validation";

vi.mock("@/feature/agent-publish/application/usecases/queries", () => ({
  readGradingBindingRow: vi.fn(),
  listAgentPublishStates: vi.fn(),
}));
vi.mock("@/feature/model-config/application/usecases/queries", () => ({
  getAgentModelConfig: vi.fn(),
}));

const rowMock = vi.mocked(readGradingBindingRow);
const statesMock = vi.mocked(listAgentPublishStates);
const configMock = vi.mocked(getAgentModelConfig);

const MODEL_CONFIG: ModelConfigView = {
  id: "cfg-1",
  name: "平台模型",
  providerType: "openai",
  model: "gpt-x",
  baseUrl: "https://api.example.com",
  contextLimit: null,
  credentialId: "cred-1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
};

beforeEach(() => {
  rowMock.mockReset();
  statesMock.mockReset();
  configMock.mockReset();
  statesMock.mockResolvedValue([]);
  configMock.mockResolvedValue(null);
});

describe("resolveGradingTarget 不可用面(D-04/C-3 统一 unavailable)", () => {
  it("无绑定行(未绑定)回 unavailable", async () => {
    rowMock.mockResolvedValue(null);

    const result = await resolveGradingTarget();

    expect(result).toEqual({ state: "unavailable" });
  });

  it("绑定行指向 agent 无发布状态行(已删清理)回 unavailable", async () => {
    rowMock.mockResolvedValue({
      agentId: "agt-del",
      operatedBy: "admin-1",
      updatedAt: new Date("2026-12-18T00:00:00Z"),
    });
    statesMock.mockResolvedValue([]);

    const result = await resolveGradingTarget();

    expect(result).toEqual({ state: "unavailable" });
  });

  it("绑定行指向 agent published=false(下架)回 unavailable", async () => {
    rowMock.mockResolvedValue({
      agentId: "agt-off",
      operatedBy: "admin-1",
      updatedAt: new Date("2026-12-18T00:00:00Z"),
    });
    statesMock.mockResolvedValue([{ agentId: "agt-off", published: false }]);

    const result = await resolveGradingTarget();

    expect(result).toEqual({ state: "unavailable" });
  });

  it("绑定 agent 已发布但模型未绑(防御臂)回 unavailable", async () => {
    rowMock.mockResolvedValue({
      agentId: "agt-nomodel",
      operatedBy: "admin-1",
      updatedAt: new Date("2026-12-18T00:00:00Z"),
    });
    statesMock.mockResolvedValue([{ agentId: "agt-nomodel", published: true }]);
    configMock.mockResolvedValue(null);

    const result = await resolveGradingTarget();

    expect(result).toEqual({ state: "unavailable" });
  });
});

describe("resolveGradingTarget bound 装配臂", () => {
  it("绑定 agent 已发布且模型已绑回 bound(含 agentId 与模型配置)", async () => {
    rowMock.mockResolvedValue({
      agentId: "agt-ok",
      operatedBy: "admin-1",
      updatedAt: new Date("2026-12-18T00:00:00Z"),
    });
    statesMock.mockResolvedValue([{ agentId: "agt-ok", published: true }]);
    configMock.mockResolvedValue(MODEL_CONFIG);

    const result = await resolveGradingTarget();

    expect(result).toEqual({
      state: "bound",
      agentId: "agt-ok",
      modelConfig: MODEL_CONFIG,
    });
  });
});
