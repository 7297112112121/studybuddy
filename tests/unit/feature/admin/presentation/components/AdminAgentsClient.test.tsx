/**
 * Agent 管理页客户端边界测试(store 桩 + 失败策略桩):装载编排调 store
 * action、失败契约经失败分支策略分派、面板事件直转 action;面板呈现归
 * 展示面测试,不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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
  // 引导配置域桩(draft/baseline null = 未装载,区段不呈现)
  guidanceDraft: null,
  guidanceBaseline: null,
  guidanceFieldErrors: [] as string[],
  guidanceLoadError: false,
  loadAgentGuidance: vi.fn(async () => ({
    ok: true,
    data: { proactiveOnboarding: false, openingPrompt: null },
  })),
  setGuidanceDraft: vi.fn(),
  selectAgent: vi.fn(),
  createAgent: vi.fn(),
  setDraft: vi.fn(),
  toggleAgentTool: vi.fn(),
  saveDraft: vi.fn(),
  discardDraft: vi.fn(),
  deleteAgent: vi.fn(),
  // 发布域桩(pendingPublish 必须为 null,undefined 会误开风险弹窗)
  publishing: false,
  publishError: false,
  pendingPublish: null as boolean | null,
  requestPublish: vi.fn(),
  confirmPublish: vi.fn(),
  cancelPublish: vi.fn(),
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
  LOCAL_ID_PREFIX: "local-",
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
  // 引导桩用 clear 保留既有实现(reset 会清掉 resolved 返回值)
  adminStore.loadAgentGuidance.mockClear();
  adminStore.setGuidanceDraft.mockClear();
  adminStore.selectAgent.mockReset();
  adminStore.createAgent.mockReset();
  adminStore.saveDraft.mockReset();
  adminStore.discardDraft.mockReset();
  adminStore.deleteAgent.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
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

  it("点新建回调 store createAgent 并注入占位名", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "新建 Agent" }));

    expect(adminStore.createAgent).toHaveBeenCalledWith("新建 Agent");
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

  it("删除经确认层后直转 store deleteAgent", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.agents = [AGENT];
    adminStore.selectedId = "agt-1";
    adminStore.draft = AGENT;

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "删除" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "删除",
      }),
    );

    expect(adminStore.deleteAgent).toHaveBeenCalledTimes(1);
  });
});

describe("AdminAgentsClient 工具集装载", () => {
  it("选中持久 agent 装载其工具集", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.selectedId = "agt-1";

    renderClient();

    await waitFor(() =>
      expect(adminStore.loadAgentTools).toHaveBeenCalledWith("agt-1"),
    );
  });

  it("未持久占位 id 跳过工具集装载", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.selectedId = "local-1";

    renderClient();

    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(1));
    expect(adminStore.loadAgentTools).not.toHaveBeenCalled();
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
