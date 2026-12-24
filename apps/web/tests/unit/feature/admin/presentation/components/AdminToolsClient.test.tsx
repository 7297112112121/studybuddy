/**
 * 工具管理页客户端边界测试(store 桩 + 失败策略桩):取数 effect 调 store
 * action、失败契约经失败分支策略分派、面板事件直转 store action;面板
 * 呈现归 ToolPanel 展示面测试,不在此测。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminToolsClient from "@/feature/admin/presentation/components/AdminToolsClient";
import type { AdminToolView } from "@/feature/tool/validation";
import { toolDraftFromView } from "@/feature/tool/domain/tool-draft";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const adminStore = vi.hoisted(() => ({
  tools: [] as AdminToolView[],
  toolsLoadError: false,
  selectedToolId: null as string | null,
  toolDraft: null as ReturnType<typeof toolDraftFromView> | null,
  toolFieldErrors: [] as string[],
  toolSaveError: false,
  toolToggling: false,
  kickAgents: null as { agentId: string; agentName: string }[] | null,
  kickLoading: false,
  loadTools: vi.fn(),
  selectTool: vi.fn(),
  createTool: vi.fn(),
  setToolDraft: vi.fn(),
  saveToolDraft: vi.fn(),
  discardToolDraft: vi.fn(),
  toggleToolState: vi.fn(),
  confirmKick: vi.fn(),
  cancelKick: vi.fn(),
}));

const contractAspect = vi.hoisted(() => ({
  useApiFailureHandler: vi.fn(),
}));

const handleApiFailure = vi.fn(
  async (_result: unknown, handlers: { onFailure: () => void }) => {
    handlers.onFailure();
  },
);

vi.mock("@/feature/tool/presentation/store", () => ({
  useToolStore: () => adminStore,
}));

vi.mock("@/share/api/contract", () => ({
  useApiFailureHandler: contractAspect.useApiFailureHandler,
}));

afterEach(() => {
  cleanup();
  adminStore.tools = [];
  adminStore.toolsLoadError = false;
  adminStore.selectedToolId = null;
  adminStore.toolDraft = null;
  adminStore.toolFieldErrors = [];
  adminStore.toolSaveError = false;
  adminStore.toolToggling = false;
  adminStore.kickAgents = null;
  adminStore.kickLoading = false;
  adminStore.loadTools.mockReset();
  adminStore.selectTool.mockReset();
  adminStore.createTool.mockReset();
  adminStore.setToolDraft.mockReset();
  adminStore.saveToolDraft.mockReset();
  adminStore.discardToolDraft.mockReset();
  adminStore.toggleToolState.mockReset();
  adminStore.confirmKick.mockReset();
  adminStore.cancelKick.mockReset();
  contractAspect.useApiFailureHandler.mockReset();
  contractAspect.useApiFailureHandler.mockReturnValue(handleApiFailure);
});

const MCP_TOOL: AdminToolView = {
  id: "tool-2",
  category: "mcp",
  key: null,
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  enabled: false,
  toolGroupKey: null,
  isTeamDeveloped: false,
  connectionConfig: {
    transport: "stdio",
    command: "docker",
    args: ["run", "srv"],
  },
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const MCP_DRAFT = toolDraftFromView(MCP_TOOL);

function clientUi() {
  return (
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminToolsClient />
    </NextIntlClientProvider>
  );
}

describe("AdminToolsClient 装载与接线", () => {
  it("挂载调 store loadTools,成功契约不分派失败策略", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [] });

    render(clientUi());

    await waitFor(() => expect(adminStore.loadTools).toHaveBeenCalledTimes(1));
    expect(handleApiFailure).not.toHaveBeenCalled();
  });

  it("装载失败契约经失败分支策略分派", async () => {
    adminStore.loadTools.mockResolvedValue({
      ok: false,
      error: "LOAD_FAILED",
    });

    render(clientUi());

    await waitFor(() => expect(handleApiFailure).toHaveBeenCalledTimes(1));
  });

  it("loadTools 返回空契约:静默忽略,不分派失败策略", async () => {
    adminStore.loadTools.mockResolvedValue(null);

    render(clientUi());

    await waitFor(() => expect(adminStore.loadTools).toHaveBeenCalledTimes(1));
    expect(handleApiFailure).not.toHaveBeenCalled();
  });

  it("loadTools 依赖变化重新拉取清单", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [] });

    const { rerender } = render(clientUi());
    await waitFor(() => expect(adminStore.loadTools).toHaveBeenCalledTimes(1));

    adminStore.loadTools = vi.fn().mockResolvedValue({ ok: true, data: [] });
    rerender(clientUi());

    await waitFor(() => expect(adminStore.loadTools).toHaveBeenCalledTimes(1));
  });

  it("新建按钮直转 store createTool 并注入默认名", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [] });

    render(clientUi());
    fireEvent.click(
      await screen.findByRole("button", { name: "新建 MCP 工具" }),
    );

    expect(adminStore.createTool).toHaveBeenCalledWith("新建 MCP 工具");
  });

  it("清单装载失败经 loadError 呈现错误条,点重试再拉清单", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [] });
    adminStore.toolsLoadError = true;

    render(clientUi());
    fireEvent.click(await screen.findByRole("button", { name: "重试" }));

    expect(adminStore.loadTools).toHaveBeenCalledTimes(2);
  });
});

describe("AdminToolsClient 面板事件直转", () => {
  function renderWithSelection() {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [MCP_TOOL] });
    adminStore.tools = [MCP_TOOL];
    adminStore.selectedToolId = "tool-2";
    adminStore.toolDraft = MCP_DRAFT;

    render(clientUi());
    return screen.findByText("代码运行器");
  }

  it("清单项点击直转 store selectTool", async () => {
    await renderWithSelection();

    fireEvent.click(screen.getByText("代码运行器"));

    expect(adminStore.selectTool).toHaveBeenCalledWith("tool-2");
  });

  it("保存/放弃直转 store action", async () => {
    await renderWithSelection();
    fireEvent.click(await screen.findByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));

    expect(adminStore.saveToolDraft).toHaveBeenCalledTimes(1);
    expect(adminStore.discardToolDraft).toHaveBeenCalledTimes(1);
  });

  it("启停开关直转 store toggleToolState(携带工具视图与目标态)", async () => {
    await renderWithSelection();
    fireEvent.click(await screen.findByRole("switch", { name: "未启用" }));

    expect(adminStore.toggleToolState).toHaveBeenCalledWith(MCP_TOOL, true);
  });

  it("字段校验标记透传面板呈现必填提示", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [MCP_TOOL] });
    adminStore.tools = [MCP_TOOL];
    adminStore.selectedToolId = "tool-2";
    adminStore.toolDraft = MCP_DRAFT;
    adminStore.toolFieldErrors = ["name"];

    render(clientUi());

    expect(await screen.findByText("请填写工具名称")).toBeDefined();
  });

  it("确认踢出直转 store confirmKick", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [MCP_TOOL] });
    adminStore.kickAgents = [{ agentId: "agt-1", agentName: "示例 agent 甲" }];

    render(clientUi());
    fireEvent.click(await screen.findByRole("button", { name: "确认踢出" }));

    expect(adminStore.confirmKick).toHaveBeenCalledTimes(1);
  });

  it("取消弹窗直转 store cancelKick", async () => {
    adminStore.loadTools.mockResolvedValue({ ok: true, data: [MCP_TOOL] });
    adminStore.kickAgents = [{ agentId: "agt-1", agentName: "示例 agent 甲" }];

    render(clientUi());
    fireEvent.click(await screen.findByRole("button", { name: "取消" }));

    expect(adminStore.cancelKick).toHaveBeenCalledTimes(1);
  });
});
