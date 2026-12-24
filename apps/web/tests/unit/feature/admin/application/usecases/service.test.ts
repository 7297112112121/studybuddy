/**
 * admin 域 agent 创建/删除编排单测(application/usecases/service):桩接
 * 框架客户端与全部 Next 侧清理臂,证创建默认未发布、模型绑定随写、失败
 * 补偿删框架、删除级联清理与清理失败留痕不上抛;含 AXY-50 来源登记清理
 * 臂(AXY-50 编码期补,CI 覆盖率门禁所需;编排语义与 AXY-31 设计一致)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  adminClientMocks,
  publishMocks,
  bindingMocks,
  dispatchMocks,
  presetMocks,
} = vi.hoisted(() => ({
  adminClientMocks: {
    adminCreateAgent: vi.fn(),
    adminDeleteAgent: vi.fn(),
  },
  publishMocks: {
    initAgentPublishState: vi.fn(),
    deleteAgentPublishState: vi.fn(),
  },
  bindingMocks: {
    upsertAgentModelBinding: vi.fn(),
    deleteAgentModelBinding: vi.fn(),
  },
  dispatchMocks: { deleteDispatchRulesForAgent: vi.fn() },
  presetMocks: { deletePresetRegistryByAgent: vi.fn() },
}));

vi.mock("@/share/ai/agent-client", () => adminClientMocks);
vi.mock("@/feature/agent-publish/application/usecases/service", () => ({
  initAgentPublishState: publishMocks.initAgentPublishState,
  deleteAgentPublishState: publishMocks.deleteAgentPublishState,
}));
vi.mock("@/feature/model-config/application/usecases/service", () => ({
  upsertAgentModelBinding: bindingMocks.upsertAgentModelBinding,
  deleteAgentModelBinding: bindingMocks.deleteAgentModelBinding,
}));
vi.mock("@/feature/dispatch/application/usecases/service", () => ({
  deleteDispatchRulesForAgent: dispatchMocks.deleteDispatchRulesForAgent,
}));
vi.mock("@/feature/preset-agent/application/usecases/service", () => ({
  deletePresetRegistryByAgent: presetMocks.deletePresetRegistryByAgent,
}));
vi.mock("@/config/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

import {
  createAdminAgent,
  deleteAdminAgent,
} from "@/feature/admin/application/usecases/service";

beforeEach(() => {
  adminClientMocks.adminCreateAgent.mockReset();
  adminClientMocks.adminDeleteAgent.mockReset();
  publishMocks.initAgentPublishState.mockReset();
  publishMocks.deleteAgentPublishState.mockReset();
  bindingMocks.upsertAgentModelBinding.mockReset();
  bindingMocks.deleteAgentModelBinding.mockReset();
  dispatchMocks.deleteDispatchRulesForAgent.mockReset();
  presetMocks.deletePresetRegistryByAgent.mockReset();
});

describe("createAdminAgent 创建编排", () => {
  it("创建回框架 id 且默认未发布状态行,缺省绑定不写(A-1)", async () => {
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-1" });
    publishMocks.initAgentPublishState.mockResolvedValue(undefined);

    await expect(createAdminAgent({ name: "甲" }, "c")).resolves.toEqual({
      id: "agt-1",
    });
    expect(adminClientMocks.adminCreateAgent).toHaveBeenCalledWith(
      { name: "甲" },
      "c",
    );
    expect(publishMocks.initAgentPublishState).toHaveBeenCalledWith("agt-1");
    expect(bindingMocks.upsertAgentModelBinding).not.toHaveBeenCalled();
  });

  it("带 modelConfigId 时随写绑定表(A-2)", async () => {
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-1" });
    publishMocks.initAgentPublishState.mockResolvedValue(undefined);
    bindingMocks.upsertAgentModelBinding.mockResolvedValue(undefined);

    await createAdminAgent({ name: "甲", modelConfigId: "mc-1" } as never, "c");
    expect(bindingMocks.upsertAgentModelBinding).toHaveBeenCalledWith(
      "agt-1",
      "mc-1",
    );
  });

  it("初始化失败补偿删框架 agent 并原样上抛,不产生半生效(E-2)", async () => {
    adminClientMocks.adminCreateAgent.mockResolvedValue({ id: "agt-1" });
    publishMocks.initAgentPublishState.mockRejectedValue(
      new Error("publish init down"),
    );
    adminClientMocks.adminDeleteAgent.mockResolvedValue(undefined);

    await expect(createAdminAgent({ name: "甲" }, "c")).rejects.toThrow(
      "publish init down",
    );
    expect(adminClientMocks.adminDeleteAgent).toHaveBeenCalledWith(
      "agt-1",
      "c",
    );
  });
});

describe("deleteAdminAgent 删除编排", () => {
  it("框架删除先行,Next 侧四清理臂随链(A-3)", async () => {
    adminClientMocks.adminDeleteAgent.mockResolvedValue(undefined);

    await expect(deleteAdminAgent("agt-1", "c")).resolves.toBeUndefined();
    expect(adminClientMocks.adminDeleteAgent).toHaveBeenCalledWith(
      "agt-1",
      "c",
    );
    expect(publishMocks.initAgentPublishState).not.toHaveBeenCalled();
    expect(bindingMocks.deleteAgentModelBinding).toHaveBeenCalledWith("agt-1");
    expect(dispatchMocks.deleteDispatchRulesForAgent).toHaveBeenCalledWith(
      "agt-1",
    );
    expect(presetMocks.deletePresetRegistryByAgent).toHaveBeenCalledWith(
      "agt-1",
    );
  });

  it("清理臂失败留痕不上抛,agent 已删残留行无害(E-2)", async () => {
    adminClientMocks.adminDeleteAgent.mockResolvedValue(undefined);
    bindingMocks.deleteAgentModelBinding.mockRejectedValue(
      new Error("binding cleanup down"),
    );

    await expect(deleteAdminAgent("agt-1", "c")).resolves.toBeUndefined();
    // 失败臂后继清理不继续:dispatch 与登记臂未触
    expect(dispatchMocks.deleteDispatchRulesForAgent).not.toHaveBeenCalled();
    expect(presetMocks.deletePresetRegistryByAgent).not.toHaveBeenCalled();
  });
});
