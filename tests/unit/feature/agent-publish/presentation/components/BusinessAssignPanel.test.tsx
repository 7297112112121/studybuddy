/**
 * 业务分配面板呈现基线测试(feature/agent-publish/presentation/components/
 * BusinessAssignPanel):双 store 以桩状态注入,intl 以 zh-CN admin 命名空间
 * 包装;证三栏骨架、agent 清单排除预定义并按发布态分组、当前绑定徽标、
 * 未发布禁用、绑定状态四态、确认弹窗链与失败条;装载编排归 store 轨。
 */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import BusinessAssignPanel from "@/feature/agent-publish/presentation/components/BusinessAssignPanel";
import adminMessages from "@/share/locales/zh-CN/admin.json";
import type { AdminAgentView } from "@/feature/admin/validation";
import type { GradingBindingStateView } from "@/feature/agent-publish/validation";

const loadGradingBindingMock = vi.hoisted(() => vi.fn(async () => {}));
const setGradingBindingMock = vi.hoisted(() => vi.fn(async () => {}));
const loadAgentsMock = vi.hoisted(() => vi.fn(async () => {}));

const bindingState = vi.hoisted(() => ({
  binding: null as GradingBindingStateView | null,
  loadError: false,
  saving: false,
  saveError: false,
  loadGradingBinding: loadGradingBindingMock,
  setGradingBinding: setGradingBindingMock,
}));

const agentsState = vi.hoisted(() => ({
  agents: [] as AdminAgentView[],
  loadAgents: loadAgentsMock,
}));

vi.mock("@/feature/agent-publish/presentation/store", () => ({
  useGradingBindingStore: vi.fn((sel: (s: typeof bindingState) => unknown) =>
    sel(bindingState),
  ),
}));

vi.mock("@/feature/admin/presentation/store", () => ({
  useAdminAgentsStore: vi.fn((sel: (s: typeof agentsState) => unknown) =>
    sel(agentsState),
  ),
}));

function agent(
  overrides: Partial<AdminAgentView> & { id: string; name: string },
): AdminAgentView {
  return {
    systemPrompt: "提示词占位",
    createdAt: "2026-12-18T10:00:00",
    editable: true,
    ...overrides,
  } as AdminAgentView;
}

const PUBLISHED_A = agent({ id: "agt-a", name: "爱学伴", published: true });
const PUBLISHED_B = agent({
  id: "agt-b",
  name: "批改乙",
  published: true,
});
const UNPUBLISHED_C = agent({ id: "agt-c", name: "草稿丙", published: false });
const PRESET_D = agent({
  id: "agt-d",
  name: "预定义丁",
  published: true,
  isPreset: true,
});

beforeEach(() => {
  bindingState.binding = null;
  bindingState.loadError = false;
  bindingState.saving = false;
  bindingState.saveError = false;
  agentsState.agents = [];
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPanel(): void {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <BusinessAssignPanel />
    </NextIntlClientProvider>,
  );
}

describe("BusinessAssignPanel 三栏骨架", () => {
  it("呈现业务列表/业务简介/Agent 列表三栏与业务条目", () => {
    renderPanel();

    expect(screen.getByText("业务列表")).toBeTruthy();
    expect(screen.getByText("业务简介")).toBeTruthy();
    expect(screen.getByText("Agent 列表")).toBeTruthy();
    expect(screen.getByTestId("business-item-grading")).toBeTruthy();
    expect(screen.getByText(/按要点逐点评判/)).toBeTruthy();
  });
});

describe("右栏 agent 清单", () => {
  it("排除系统预定义并按已发布/未发布分组计数", () => {
    agentsState.agents = [PUBLISHED_A, UNPUBLISHED_C, PRESET_D];
    renderPanel();

    expect(screen.getByText("已发布(1)")).toBeTruthy();
    expect(screen.getByText("未发布(1)")).toBeTruthy();
    expect(screen.getByTestId("business-agent-agt-a")).toBeTruthy();
    expect(screen.queryByTestId("business-agent-agt-d")).toBeNull();
  });

  it("未发布条目禁用带提示,已发布条目可点", () => {
    agentsState.agents = [PUBLISHED_A, UNPUBLISHED_C];
    renderPanel();

    const publishedBtn = screen.getByTestId("business-agent-agt-a");
    const unpublishedBtn = screen.getByTestId("business-agent-agt-c");
    expect((unpublishedBtn as HTMLButtonElement).disabled).toBe(true);
    expect(unpublishedBtn.getAttribute("title")).toBe(
      "未发布 agent 不可绑定,请先发布",
    );
    expect((publishedBtn as HTMLButtonElement).disabled).toBe(false);
  });

  it("当前绑定 agent 呈现徽标", () => {
    bindingState.binding = {
      state: "bound",
      agentId: "agt-a",
      agentName: "爱学伴",
    };
    agentsState.agents = [PUBLISHED_A, PUBLISHED_B];
    renderPanel();

    expect(screen.getByText("当前绑定")).toBeTruthy();
    const item = screen.getByTestId("business-agent-agt-a");
    expect(item.textContent).toContain("爱学伴");
    expect(
      screen.getByTestId("business-agent-agt-b").textContent,
    ).not.toContain("当前绑定");
  });

  it("无 agent 呈现空态", () => {
    renderPanel();

    expect(screen.getByTestId("business-agents-empty")).toBeTruthy();
  });
});

describe("中栏绑定状态四态", () => {
  it("未绑定/已绑定/已失效/未装载按状态视图呈现", () => {
    bindingState.binding = { state: "unbound" };
    renderPanel();
    expect(screen.getByTestId("business-unbound").textContent).toContain(
      "未绑定",
    );
    cleanup();

    bindingState.binding = {
      state: "bound",
      agentId: "agt-a",
      agentName: "爱学伴",
    };
    renderPanel();
    expect(screen.getByTestId("business-bound").textContent).toContain(
      "爱学伴",
    );
    cleanup();

    bindingState.binding = { state: "invalid", agentId: "agt-x" };
    renderPanel();
    expect(screen.getByTestId("business-invalid-badge")).toBeTruthy();
    cleanup();

    bindingState.binding = null;
    renderPanel();
    expect(screen.getByTestId("business-idle")).toBeTruthy();
  });

  it("装载失败条呈现并可重试", () => {
    bindingState.loadError = true;
    renderPanel();

    expect(screen.getByTestId("business-load-error")).toBeTruthy();
    fireEvent.click(screen.getByText("重试"));
    expect(loadGradingBindingMock).toHaveBeenCalledTimes(2); // 挂载 1 次 + 重试
  });

  it("保存失败条呈现于状态卡内", () => {
    bindingState.saveError = true;
    renderPanel();

    expect(screen.getByTestId("business-save-error")).toBeTruthy();
  });
});

describe("绑定确认链", () => {
  it("点击已发布条目开确认弹窗,确认转 setGradingBinding 并收弹窗", () => {
    agentsState.agents = [PUBLISHED_A];
    renderPanel();

    fireEvent.click(screen.getByTestId("business-agent-agt-a"));
    expect(screen.getByText("确认绑定批改 agent")).toBeTruthy();
    expect(screen.getByText(/按「爱学伴」执行/)).toBeTruthy();

    fireEvent.click(screen.getByTestId("business-binding-confirm"));
    expect(setGradingBindingMock).toHaveBeenCalledWith("agt-a");
  });

  it("取消关闭弹窗不提交", () => {
    agentsState.agents = [PUBLISHED_A];
    renderPanel();

    fireEvent.click(screen.getByTestId("business-agent-agt-a"));
    fireEvent.click(screen.getByText("取消"));

    expect(setGradingBindingMock).not.toHaveBeenCalled();
  });
});
