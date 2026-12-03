/**
 * Agent 管理页客户端边界测试(store 桩 + 失败策略桩):装载编排调 store
 * action、失败契约经失败分支策略分派、面板事件直转 action;面板呈现归
 * 展示面测试,不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminAgentsClient from "@/features/admin/components/AdminAgentsClient";
import adminMessages from "@/locales/zh-CN/admin.json";

const adminStore = vi.hoisted(() => ({
  agents: [] as Array<{
    id: string;
    name: string;
    systemPrompt: string;
    createdAt: string;
    editable: boolean;
  }>,
  selectedId: null as string | null,
  loadError: false,
  nameError: false,
  draftName: "",
  draftPrompt: "",
  saveError: false,
  loadAgents: vi.fn(),
  selectAgent: vi.fn(),
  createAgent: vi.fn(),
  setDraftName: vi.fn(),
  setDraftPrompt: vi.fn(),
  saveDraft: vi.fn(),
  discardDraft: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

const handleApiFailure = vi.fn(async (_result: unknown, handlers: { onFailure: () => void }) => {
  handlers.onFailure();
});

vi.mock("@/stores/admin", () => ({
  useAdminStore: () => adminStore,
}));

vi.mock("@/api/contract", () => ({
  useApiFailureHandler: contractAspect.useApiFailureHandler,
}));

afterEach(() => {
  cleanup();
  adminStore.loadAgents.mockReset();
  adminStore.selectAgent.mockReset();
  adminStore.createAgent.mockReset();
  adminStore.saveDraft.mockReset();
  adminStore.discardDraft.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

function renderClient() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminAgentsClient />
    </NextIntlClientProvider>,
  );
}

describe("AdminAgentsClient 装载与接线", () => {
  it("装载 effect 调 store loadAgents", async () => {
    adminStore.loadAgents.mockResolvedValue(null);

    renderClient();

    await waitFor(() => expect(adminStore.loadAgents).toHaveBeenCalledTimes(1));
  });

  it("装载失败契约经失败分支策略分派", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: false, error: "LOAD_FAILED" });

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

  it("空名校验标记透传面板呈现必填提示", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.nameError = true;
    adminStore.agents = [
      {
        id: "agt-1",
        name: "示例 agent 甲",
        systemPrompt: "提示词原文",
        createdAt: "2026-12-01",
        editable: true,
      },
    ];
    adminStore.selectedId = "agt-1";

    renderClient();

    expect(await screen.findByText("请填写 agent 名称")).toBeDefined();
  });

  it("点保存/放弃直转 store action", async () => {
    adminStore.loadAgents.mockResolvedValue({ ok: true, data: [] });
    adminStore.agents = [
      {
        id: "agt-1",
        name: "示例 agent 甲",
        systemPrompt: "提示词原文",
        createdAt: "2026-12-01",
        editable: true,
      },
    ];
    adminStore.selectedId = "agt-1";
    adminStore.draftPrompt = "提示词原文";

    renderClient();
    fireEvent.click(await screen.findByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃" }));

    expect(adminStore.saveDraft).toHaveBeenCalledTimes(1);
    expect(adminStore.discardDraft).toHaveBeenCalledTimes(1);
  });
});
