/**
 * Agent 管理页客户端边界测试(store 桩 + 失败策略桩):装载编排调 store
 * action、失败契约经失败分支策略分派、面板事件直转 action;面板呈现归
 * 展示面测试,不在此测。创建/删除/引导接线已随 AXY-29 收敛移除。
 */
import { afterEach, describe, expect, it, vi } from "vitest";

// 子组件隔离:预定义添加弹窗自带装载与失败态(独立呈现基线),本靶只证
// store 编排与失败分派,隔离其自装载 fetch 对 jsdom 的 unhandled error
// (AXY-50 编码期补,与 AgentManagerPanel 靶同隔离)
vi.mock("@/feature/preset-agent", () => ({
  PresetAddDialog: () => null,
}));

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminAgentsClient from "@/feature/admin/presentation/components/AdminAgentsClient";
import type { AdminAgentView } from "@/feature/admin/validation";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const modelConfigStore = vi.hoisted(() => ({
  modelConfigs: [] as never[],
  loadModelConfigs: vi.fn(),
}));

const toolStore = vi.hoisted(() => ({
  tools: [] as never[],
  loadTools: vi.fn(),
}));

const adminStore = vi.hoisted(() => ({
  agents: [] as AdminAgentView[],
  agentToolIds: [] as string[],
  selectedId: null as string | null,
  draft: null as AdminAgentView | null,
  loadError: false,
  fieldErrors: [] as string[],
  saveError: false,
  loadAgents: vi.fn(),
  loadAgentTools: vi.fn(),
  selectAgent: vi.fn(),
  setDraft: vi.fn(),
  toggleAgentTool: vi.fn(),
  saveDraft: vi.fn(),
  discardDraft: vi.fn(),
  // 发布域桩(pendingPublish 必须为 null,undefined 会误开风险弹窗)
  publishing: false,
  publishError: false,
  pendingPublish: null as boolean | null,
  requestPublish: vi.fn(),
  confirmPublish: vi.fn(),
  cancelPublish: vi.fn(),
  // 投送域桩(AXY-32;开合态必须显式 false/null,防误开弹窗)
  dispatchRules: [] as never[],
  dispatchLoaded: false,
  dispatchLoadError: false,
  dispatchCreateOpen: false,
  dispatchCreating: false,
  dispatchError: false,
  pendingDispatchToggle: null as { ruleId: string; enabled: boolean } | null,
  dispatchToggling: false,
  dispatchToggleError: false,
  pendingDispatchDeleteId: null as string | null,
  dispatchDeleting: false,
  dispatchDeleteError: false,
  loadDispatchRules: vi.fn(),
  requestDispatchCreate: vi.fn(),
  submitDispatchCreate: vi.fn(),
  cancelDispatchCreate: vi.fn(),
  requestDispatchToggle: vi.fn(),
  confirmDispatchToggle: vi.fn(),
  cancelDispatchToggle: vi.fn(),
  requestDispatchDelete: vi.fn(),
  confirmDispatchDelete: vi.fn(),
  cancelDispatchDelete: vi.fn(),
  // 创建/删除域桩(AXY-31;开合态必须显式 false,null 会误开确认弹窗)
  createOpen: false,
  creating: false,
  createError: false,
  pendingDeleteId: null as string | null,
  deleting: false,
  deleteError: false,
  requestCreate: vi.fn(),
  submitCreate: vi.fn(),
  cancelCreate: vi.fn(),
  requestDelete: vi.fn(),
  confirmDelete: vi.fn(),
  cancelDelete: vi.fn(),
  // 预定义更新域桩(AXY-66;开合态必须显式 false/null)
  pendingPresetUpdate: false,
  presetUpdating: false,
  presetUpdateError: null as "modelMissing" | "failed" | null,
  requestPresetUpdate: vi.fn(),
  confirmPresetUpdate: vi.fn(),
  cancelPresetUpdate: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

const handleApiFailure = vi.fn(
  async (_result: unknown, handlers: { onFailure: () => void }) => {
    handlers.onFailure();
  },
);

vi.mock("@/feature/admin/presentation/store", () => ({
  useAdminAgentsStore: () => adminStore,
}));

vi.mock("@/feature/model-config/presentation/store", () => ({
  useModelConfigStore: (
    selector?: (state: typeof modelConfigStore) => unknown,
  ) => (selector ? selector(modelConfigStore) : modelConfigStore),
}));

vi.mock("@/feature/tool/presentation/store", () => ({
  useToolStore: (selector?: (state: typeof toolStore) => unknown) =>
    selector ? selector(toolStore) : toolStore,
}));

vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: contractAspect.useApiFailureHandler,
}));

afterEach(() => {
  cleanup();
  adminStore.selectedId = null;
  adminStore.agents = [];
  adminStore.loadAgents.mockReset();
  modelConfigStore.loadModelConfigs.mockReset();
  toolStore.loadTools.mockReset();
  adminStore.loadAgentTools.mockReset();
  adminStore.loadDispatchRules?.mockReset();
  adminStore.selectAgent.mockReset();
  adminStore.saveDraft.mockReset();
  adminStore.discardDraft.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
  adminStore.createOpen = false;
  adminStore.pendingDeleteId = null;
});

const AGENT: AdminAgentView = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "提示词原文",
  createdAt: "2026-12-01",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
};

function clientUi() {
  return (
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminAgentsClient />
    </NextIntlClientProvider>
  );
}

function renderClient() {
  return render(clientUi());
}

describe("AdminAgentsClient 装载与接线", () => {
  it("装载 effect 调 store loadAgents", async () => {
    adminStore.loadAgents.mockResolvedValue(null);

    renderClient();

    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(1));
  });

  it("装载失败契约经失败分支策略分派", async () => {
    adminStore.loadAgents.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });

    renderClient();

    await waitFor(() => expect(handleApiFailure).toHaveBeenCalledTimes(1));
  });

  it("装载成功契约不再分派失败策略", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    renderClient();

    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(1));
    expect(handleApiFailure).not.toHaveBeenCalled();
  });

  it("装载失败点重试回调 store loadAgents", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.loadError = true;

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    // effect 首拉一次 + 重试一次
    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(2));
  });

  it("字段校验标记透传面板呈现必填提示", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.fieldErrors = ["name"];
    adminStore.agents = [AGENT];
    adminStore.selectedId = "agt-1";
    adminStore.draft = AGENT;

    renderClient();

    expect(await screen.findByText("请填写 agent 名称")).toBeDefined();
  });

  it("点保存/放弃直转 store action", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.agents = [AGENT];
    adminStore.selectedId = "agt-1";
    adminStore.draft = AGENT;

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));

    expect(adminStore.saveDraft).toHaveBeenCalledTimes(1);
    expect(adminStore.discardDraft).toHaveBeenCalledTimes(1);
  });

  it("挂载即并行拉取模型配置与工具清单", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    renderClient();

    await waitFor(() => {
      expect(modelConfigStore.loadModelConfigs).toHaveBeenCalledTimes(1);
      expect(toolStore.loadTools).toHaveBeenCalledTimes(1);
    });
  });

  it("selectedId 变化重新装载对应 agent 的工具集", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    const { rerender } = renderClient();
    adminStore.selectedId = "agt-1";
    rerender(clientUi());

    await waitFor(() =>
      expect(adminStore.loadAgentTools).toHaveBeenCalledWith("agt-1"),
    );
  });
});

describe("AdminAgentsClient 装载依赖", () => {
  it("loadAgents 依赖变化重新拉取清单", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    const { rerender } = renderClient();
    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(1));

    adminStore.loadAgents = vi.fn().mockResolvedValue({ ok: true, data: [] });
    rerender(clientUi());

    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(1));
  });

  it("loadModelConfigs 依赖变化重新拉取", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    const { rerender } = renderClient();
    await waitFor(() =>
      expect(modelConfigStore.loadModelConfigs).toHaveBeenCalledTimes(1),
    );

    modelConfigStore.loadModelConfigs = vi.fn();
    rerender(clientUi());

    await waitFor(() =>
      expect(modelConfigStore.loadModelConfigs).toHaveBeenCalledTimes(1),
    );
  });

  it("loadTools 依赖变化重新拉取", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    const { rerender } = renderClient();
    await waitFor(() => expect(toolStore.loadTools).toHaveBeenCalledTimes(1));

    toolStore.loadTools = vi.fn();
    rerender(clientUi());

    await waitFor(() => expect(toolStore.loadTools).toHaveBeenCalledTimes(1));
  });
});
