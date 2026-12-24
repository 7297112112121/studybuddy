/**
 * Agent 管理主从面板测试(纯 props 驱动):清单/空态/装载失败呈现、编辑
 * 区装配配置表单、未保存改动条、保存回调与发布确认层;store 编排归
 * stores/admin.test.ts,真实链路归接口轨与 e2e 轨。(AXY-31:新建/删除
 * 入口恢复,对应交互用例见文末新组。)
 */
import { afterEach, describe, expect, it, vi } from "vitest";

// 子组件隔离:预定义区段自带装载与失败态(独立 8 例呈现基线),面板靶
// 只证 admin 主从编排,隔离其「重试」钮对按钮查询的干扰(AXY-50 编码期)
vi.mock("@/feature/preset-agent", () => ({
  PresetAddDialog: () => null,
}));

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentManagerPanel from "@/feature/admin/presentation/components/AgentManagerPanel";
import type { AdminAgentView } from "@/feature/admin/validation";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/feature/admin/domain/agent-config";
import type { DispatchRuleView } from "@/feature/dispatch/validation";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const AGENT: AdminAgentView = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "提示词原文",
  createdAt: "2026-12-01T10:00:00",
  editable: true,
  chatConfig: AGENT_CHAT_CONFIG_DEFAULTS,
};

type PanelProps = Parameters<typeof AgentManagerPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    agents: [AGENT],
    modelConfigs: [],
    tools: [],
    agentToolIds: new Set<string>(),
    selectedId: "agt-1",
    draft: AGENT,
    saveError: false,
    fieldErrors: new Set<string>(),
    loadError: false,
    onSelect: vi.fn(),
    onDraftChange: vi.fn(),
    onToggleTool: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onRetry: vi.fn(),
    onReloadAgents: vi.fn(),
    publishing: false,
    publishError: false,
    publishErrorCode: null,
    pendingPublish: null,
    onTogglePublish: vi.fn(),
    onConfirmPublish: vi.fn(),
    onCancelPublish: vi.fn(),
    createOpen: false,
    creating: false,
    createError: false,
    onCreate: vi.fn(),
    onCreateSubmit: vi.fn(),
    onCancelCreate: vi.fn(),
    pendingDeleteId: null,
    deleting: false,
    deleteError: false,
    onDeleteAgent: vi.fn(),
    onConfirmDelete: vi.fn(),
    onCancelDelete: vi.fn(),
    pendingPresetUpdate: false,
    presetUpdating: false,
    presetUpdateError: null,
    onRequestPresetUpdate: vi.fn(),
    onConfirmPresetUpdate: vi.fn(),
    onCancelPresetUpdate: vi.fn(),
    dispatchRules: [],
    dispatchLoadError: false,
    dispatchCreateOpen: false,
    dispatchCreating: false,
    dispatchError: false,
    pendingDispatchToggle: null,
    dispatchToggling: false,
    dispatchToggleError: false,
    pendingDispatchDeleteId: null,
    dispatchDeleting: false,
    dispatchDeleteError: false,
    onLoadDispatchRulesRetry: vi.fn(),
    onCreateDispatch: vi.fn(),
    onSubmitDispatchCreate: vi.fn(),
    onCancelDispatchCreate: vi.fn(),
    onToggleDispatchRequest: vi.fn(),
    onConfirmDispatchToggle: vi.fn(),
    onCancelDispatchToggle: vi.fn(),
    onDeleteDispatchRequest: vi.fn(),
    onConfirmDispatchDelete: vi.fn(),
    onCancelDispatchDelete: vi.fn(),
    ...overrides,
  };
}

function renderPanel(props: PanelProps) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AgentManagerPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("AgentManagerPanel 主从面板", () => {
  it("无选中项呈现空态引导", () => {
    renderPanel(baseProps({ selectedId: null, draft: null }));

    expect(screen.getByText("从左侧选择一个 Agent")).toBeDefined();
  });

  it("过渡态:选中项缺失但有草稿:呈现空态引导", () => {
    renderPanel(baseProps({ selectedId: null, draft: AGENT }));

    expect(screen.getByText("从左侧选择一个 Agent")).toBeDefined();
  });

  it("草稿缺失:呈现空态引导", () => {
    renderPanel(baseProps({ draft: null }));

    expect(screen.getByText("从左侧选择一个 Agent")).toBeDefined();
  });

  it("选中项呈现编辑区:名称输入值与配置表单在场", () => {
    renderPanel(baseProps());

    expect((screen.getByLabelText("名称") as HTMLInputElement).value).toBe(
      "示例 agent 甲",
    );
    expect(screen.getByRole("button", { name: "保存" })).toBeDefined();
  });

  it("草稿偏离选中项 → 呈现未保存改动条与放弃快捷入口", () => {
    renderPanel(
      baseProps({
        draft: { ...AGENT, systemPrompt: "改过" },
      }),
    );

    expect(screen.getByText("有未保存改动")).toBeDefined();
    const bar = screen.getByText("有未保存改动").closest("div");
    expect(bar).not.toBeNull();
    expect(
      within(bar as HTMLElement).getByRole("button", { name: "放弃改动" }),
    ).toBeDefined();
    expect(screen.getAllByRole("button", { name: "放弃改动" }).length).toBe(2);
    const discardButtons = screen.getAllByRole("button", { name: "放弃改动" });
    fireEvent.click(discardButtons[0] as HTMLElement);

    expect(
      (screen.getByLabelText("系统提示词") as HTMLTextAreaElement).className,
    ).toContain("border-primary");
  });

  it("字段错误就地呈现:fieldErrors 含 name 显示必填文案", () => {
    renderPanel(baseProps({ fieldErrors: new Set(["name"]) }));

    expect(screen.getByText("请填写 agent 名称")).toBeDefined();
  });

  it("保存/放弃回调直转", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃改动" }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onDiscard).toHaveBeenCalledTimes(1);
  });

  it("只读项禁用编辑:name 输入不可用且无保存钮", () => {
    renderPanel(
      baseProps({
        agents: [{ ...AGENT, editable: false }],
      }),
    );

    expect((screen.getByLabelText("名称") as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
  });

  it("清单项点击触发 onSelect", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByText("示例 agent 甲"));

    expect(props.onSelect).toHaveBeenCalledWith("agt-1");
  });

  it("条目卡片呈现摘要/日期与发布状态点(已发布绿/未发布红)", () => {
    renderPanel(
      baseProps({
        agents: [
          AGENT,
          { ...AGENT, id: "agt-2", name: "乙", published: false },
        ],
      }),
    );

    expect(screen.getAllByText("提示词原文").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("12-01").length).toBe(2);
    expect(screen.getByText("示")).toBeDefined();
    const publishedDot = screen.getByTestId("agent-status-agt-1");
    expect(publishedDot.className).toContain("bg-emerald-500");
    expect(publishedDot.getAttribute("title")).toBe("已发布");
    const unpublishedDot = screen.getByTestId("agent-status-agt-2");
    expect(unpublishedDot.className).toContain("bg-red-500");
    expect(unpublishedDot.getAttribute("title")).toBe("未发布");
  });

  it("清单选中项高亮,未选中项无高亮底色", () => {
    renderPanel(
      baseProps({
        agents: [AGENT, { ...AGENT, id: "agt-2", name: "乙" }],
        selectedId: "agt-1",
      }),
    );

    const activeItem = screen
      .getByTestId("agent-status-agt-1")
      .closest("button");
    const inactiveItem = screen
      .getByTestId("agent-status-agt-2")
      .closest("button");
    // (?<!:) 排除 active:bg-accent 悬停/按压变体的子串
    expect(activeItem?.className).toMatch(/(?<!:)bg-accent/);
    expect(inactiveItem?.className).not.toMatch(/(?<!:)bg-accent/);
  });

  it("空清单呈现空态文案", () => {
    renderPanel(baseProps({ agents: [], selectedId: null, draft: null }));

    expect(screen.getByText("暂无 Agent")).toBeDefined();
  });

  it("装载失败呈现失败文案", () => {
    renderPanel(
      baseProps({ agents: [], selectedId: null, draft: null, loadError: true }),
    );

    expect(screen.getByText("清单加载失败")).toBeDefined();
  });

  it("保存失败条就地呈现", () => {
    renderPanel(baseProps({ saveError: true }));

    expect(screen.getByText("保存失败,请稍后重试")).toBeDefined();
  });

  it("草稿与选中项一致:不呈现未保存改动条", () => {
    renderPanel(baseProps());

    expect(screen.queryByText("有未保存改动")).toBeNull();
  });

  it("只读项有未保存改动:呈现改动条但无放弃快捷入口", () => {
    renderPanel(
      baseProps({
        agents: [{ ...AGENT, editable: false }],
        draft: { ...AGENT, systemPrompt: "改过" },
      }),
    );

    expect(screen.getByText("有未保存改动")).toBeDefined();
    expect(screen.queryAllByRole("button", { name: "放弃改动" })).toHaveLength(
      0,
    );
  });

  it("只读项呈现底部占位,可编辑项无占位", () => {
    const readonlyView = renderPanel(
      baseProps({
        agents: [{ ...AGENT, editable: false }],
      }),
    );
    expect(readonlyView.container.querySelector(".pb-4")).not.toBeNull();

    cleanup();
    const editableView = renderPanel(baseProps());
    expect(editableView.container.querySelector(".pb-4")).toBeNull();
  });

  it("装载失败呈现错误条,重试回调 onRetry", () => {
    const props = baseProps({
      agents: [],
      selectedId: null,
      draft: null,
      loadError: true,
    });
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("发布域(agent 发布闸门)", () => {
  const AGENT_UNPUBLISHED: AdminAgentView = { ...AGENT, published: false };

  it("清单行状态点承载发布态(缺省=绿点已发布,false=红点未发布)", () => {
    renderPanel(baseProps());

    const publishedDot = screen.getByTestId("agent-status-agt-1");
    expect(publishedDot.className).toContain("bg-emerald-500");
    expect(publishedDot.getAttribute("title")).toBe("已发布");

    cleanup();
    renderPanel(
      baseProps({ agents: [AGENT_UNPUBLISHED], draft: AGENT_UNPUBLISHED }),
    );
    const unpublishedDot = screen.getByTestId("agent-status-agt-1");
    expect(unpublishedDot.className).toContain("bg-red-500");
    expect(unpublishedDot.getAttribute("title")).toBe("未发布");
  });

  it("操作条发布钮按当前态翻转:已发布呈「取消对外发布」,未发布呈「对外发布」", () => {
    renderPanel(baseProps());
    expect(screen.getByRole("button", { name: "取消对外发布" })).toBeDefined();

    cleanup();
    renderPanel(
      baseProps({ agents: [AGENT_UNPUBLISHED], draft: AGENT_UNPUBLISHED }),
    );
    expect(screen.getByRole("button", { name: "对外发布" })).toBeDefined();
  });

  it("未持久占位(createdAt 为空)不呈现发布钮", () => {
    const placeholder: AdminAgentView = { ...AGENT_UNPUBLISHED, createdAt: "" };
    renderPanel(baseProps({ agents: [placeholder], draft: placeholder }));

    expect(screen.queryByRole("button", { name: "对外发布" })).toBeNull();
    expect(screen.queryByRole("button", { name: "取消对外发布" })).toBeNull();
  });

  it("发布钮点击目标态直传 onTogglePublish(未发布→true)", () => {
    const onTogglePublish = vi.fn();
    renderPanel(
      baseProps({
        agents: [AGENT_UNPUBLISHED],
        draft: AGENT_UNPUBLISHED,
        onTogglePublish,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "对外发布" }));

    expect(onTogglePublish).toHaveBeenCalledTimes(1);
    expect(onTogglePublish).toHaveBeenCalledWith(true);
  });

  it("风险弹窗开:呈现方向对应标题与风险文案,确认转 onConfirmPublish", () => {
    const onConfirmPublish = vi.fn();
    renderPanel(baseProps({ pendingPublish: true, onConfirmPublish }));

    expect(screen.getByText("确认对外发布该 Agent?")).toBeDefined();
    expect(screen.getByText(/将出现在所有用户的 agent 列表中/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "对外发布" }));
    expect(onConfirmPublish).toHaveBeenCalledTimes(1);
  });

  it("取消发布方向弹窗文案对应,取消钮转 onCancelPublish 且状态不变", () => {
    const onCancelPublish = vi.fn();
    renderPanel(baseProps({ pendingPublish: false, onCancelPublish }));

    expect(screen.getByText("确认取消对外发布?")).toBeDefined();
    expect(screen.getByText(/将从用户的 agent 列表中撤下/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "取消" }));
    expect(onCancelPublish).toHaveBeenCalledTimes(1);
  });

  it("publishing 在途确认钮禁用防双发", () => {
    renderPanel(baseProps({ pendingPublish: true, publishing: true }));

    const dialog = screen.getByRole("alertdialog");
    expect(
      within(dialog).getByRole("button", { name: "对外发布" }),
    ).toHaveProperty("disabled", true);
  });

  it("publishError 失败条呈现于弹窗内(操作没有成功,请重试)", () => {
    renderPanel(baseProps({ pendingPublish: true, publishError: true }));

    expect(screen.getByText("操作没有成功,请重试")).toBeDefined();
  });

  it("MODEL_MISSING 失败条呈现先绑模型指引,不落笼统失败文案", () => {
    renderPanel(
      baseProps({
        pendingPublish: true,
        publishError: true,
        publishErrorCode: "AI_MODEL_MISSING",
      }),
    );

    expect(screen.getByText(/未绑定模型/)).toBeDefined();
    expect(screen.queryByText("操作没有成功,请重试")).toBeNull();
  });

  it("弹窗关(pendingPublish 为 null)不呈现风险弹窗", () => {
    renderPanel(baseProps({ pendingPublish: null }));

    expect(screen.queryByText("确认对外发布该 Agent?")).toBeNull();
    expect(screen.queryByText("确认取消对外发布?")).toBeNull();
  });
});

describe("AXY-31 新建与删除交互(设计骨架,交互预期红待实现轨)", () => {
  it("清单头部呈现新建入口,点击上抛 onCreate", () => {
    const onCreate = vi.fn();
    renderPanel(baseProps({ onCreate }));

    fireEvent.click(screen.getByRole("button", { name: "新建 Agent" }));

    expect(onCreate).toHaveBeenCalledTimes(1);
  });

  it("createOpen=true 呈现新建弹窗:填写后提交携载荷上抛", () => {
    const onCreateSubmit = vi.fn();
    renderPanel(baseProps({ createOpen: true, onCreateSubmit }));

    // "新建 Agent" 文案两处(清单入口钮 + 弹窗标题):取弹窗标题所在对话框
    const dialog = screen
      .getAllByText("新建 Agent")
      .map((node) => node.closest("[role='alertdialog']"))
      .find((node): node is HTMLElement => node !== null) as HTMLElement;
    fireEvent.change(within(dialog).getByLabelText("名称"), {
      target: { value: "新伙伴" },
    });
    fireEvent.change(within(dialog).getByLabelText("系统提示词"), {
      target: { value: "提示词" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "创建" }));

    expect(onCreateSubmit).toHaveBeenCalledWith({
      name: "新伙伴",
      systemPrompt: "提示词",
      modelConfigId: undefined,
    });
  });

  it("删除按钮在场,点击上抛 onDeleteAgent 携选中项 id", () => {
    const onDeleteAgent = vi.fn();
    renderPanel(baseProps({ onDeleteAgent }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    expect(onDeleteAgent).toHaveBeenCalledWith("agt-1");
  });

  it("pendingDeleteId 在场呈现删除确认弹窗:确认上抛 onConfirmDelete", () => {
    const onConfirmDelete = vi.fn();
    renderPanel(baseProps({ pendingDeleteId: "agt-1", onConfirmDelete }));

    expect(screen.getByText("确认删除该 Agent?")).toBeDefined();
    // 同名"删除"按钮两枚(操作行 + 弹窗确认钮):取弹窗内那枚
    const dialog = screen
      .getByText("确认删除该 Agent?")
      .closest("[role='alertdialog']");
    const confirmButton = within(
      (dialog ?? document.body) as HTMLElement,
    ).getByRole("button", { name: "删除" });
    fireEvent.click(confirmButton);

    expect(onConfirmDelete).toHaveBeenCalledTimes(1);
  });
});

describe("AXY-29 平台角色管理收敛(AXY-31 修订)", () => {
  it("AC-1 选中角色的修改与查阅能力保留:保存/放弃改动/取消发布照常在场(预期绿)", () => {
    renderPanel(baseProps());

    expect(screen.getByRole("button", { name: "保存" })).toBeDefined();
    expect(screen.getByRole("button", { name: "放弃改动" })).toBeDefined();
    expect(screen.getByRole("button", { name: "取消对外发布" })).toBeDefined();
  });
});

// ── AXY-32 投送区段交互 ──

const DISPATCH_RULE: DispatchRuleView = {
  id: "r-1",
  agentId: "agt-1",
  scheduleSpec: { mode: "daily", time: "08:00" },
  actionType: "report",
  contentText: "检查学习计划并汇报进度",
  enabled: false,
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

describe("AXY-32 投送区段呈现", () => {
  it("已发布 agent 呈现投送区段与新建投送入口,点击上抛 onCreateDispatch", () => {
    const onCreateDispatch = vi.fn();
    renderPanel(baseProps({ onCreateDispatch }));

    const section = screen.getByTestId("dispatch-section");
    expect(within(section).getByText("定时投送")).toBeDefined();
    fireEvent.click(within(section).getByRole("button", { name: "新建投送" }));

    expect(onCreateDispatch).toHaveBeenCalledTimes(1);
  });

  it("未发布 agent 呈现发布前提提示,不呈现配置面", () => {
    const agent: AdminAgentView = { ...AGENT, published: false };
    renderPanel(baseProps({ agents: [agent], draft: agent }));

    const section = screen.getByTestId("dispatch-section");
    expect(
      within(section).getByText("Agent 发布后才能配置定时投送"),
    ).toBeDefined();
    expect(
      within(section).queryByRole("button", { name: "新建投送" }),
    ).toBeNull();
  });

  it("空清单呈现空态文案", () => {
    renderPanel(baseProps());

    expect(screen.getByText("暂无投送规则")).toBeDefined();
  });

  it("规则行呈现动作/内容与闹钟时刻,开关翻动携规则 id 与目标态上抛", () => {
    const onToggleRequest = vi.fn();
    renderPanel(
      baseProps({
        dispatchRules: [DISPATCH_RULE],
        onToggleDispatchRequest: onToggleRequest,
      }),
    );

    const section = screen.getByTestId("dispatch-section");
    expect(
      within(section).getByText(/静默执行后汇报 · 检查学习计划并汇报进度/),
    ).toBeDefined();
    expect(within(section).getByText("每天 08:00")).toBeDefined();

    fireEvent.click(within(section).getByRole("switch"));

    expect(onToggleRequest).toHaveBeenCalledWith("r-1", true);
  });

  it("清单加载失败呈现失败条,重试上抛 onLoadDispatchRulesRetry", () => {
    const onRetry = vi.fn();
    renderPanel(
      baseProps({ dispatchLoadError: true, onLoadDispatchRulesRetry: onRetry }),
    );

    const section = screen.getByTestId("dispatch-section");
    fireEvent.click(within(section).getByRole("button", { name: "重试" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("规则行删除入口上抛 onDeleteDispatchRequest 携规则 id", () => {
    const onDeleteDispatchRequest = vi.fn();
    renderPanel(
      baseProps({
        dispatchRules: [DISPATCH_RULE],
        onDeleteDispatchRequest,
      }),
    );

    const section = screen.getByTestId("dispatch-section");
    fireEvent.click(within(section).getByRole("button", { name: "删除" }));

    expect(onDeleteDispatchRequest).toHaveBeenCalledWith("r-1");
  });
});

describe("AXY-32 投送风险确认弹窗", () => {
  it("启用方向弹窗:标题与风险文案对应,确认上抛 onConfirmDispatchToggle", () => {
    const onConfirmDispatchToggle = vi.fn();
    renderPanel(
      baseProps({
        pendingDispatchToggle: { ruleId: "r-1", enabled: true },
        onConfirmDispatchToggle,
      }),
    );

    expect(screen.getByText("确认启用该投送?")).toBeDefined();
    expect(screen.getByText(/到点时被该 Agent 主动触达/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "确认启用" }));

    expect(onConfirmDispatchToggle).toHaveBeenCalledTimes(1);
  });

  it("停用方向弹窗标题对应,取消上抛 onCancelDispatchToggle 且状态不变", () => {
    const onCancelDispatchToggle = vi.fn();
    renderPanel(
      baseProps({
        pendingDispatchToggle: { ruleId: "r-1", enabled: false },
        onCancelDispatchToggle,
      }),
    );

    expect(screen.getByText("确认停用该投送?")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancelDispatchToggle).toHaveBeenCalledTimes(1);
  });

  it("dispatchToggleError 失败条呈现于弹窗内,确认钮在途禁用防双发", () => {
    renderPanel(
      baseProps({
        pendingDispatchToggle: { ruleId: "r-1", enabled: true },
        dispatchToggleError: true,
        dispatchToggling: true,
      }),
    );

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("操作没有成功,请重试")).toBeDefined();
    expect(
      within(dialog).getByRole("button", { name: "确认启用" }),
    ).toHaveProperty("disabled", true);
  });

  it("删除确认弹窗:确认上抛 onConfirmDispatchDelete", () => {
    const onConfirmDispatchDelete = vi.fn();
    renderPanel(
      baseProps({
        pendingDispatchDeleteId: "r-1",
        onConfirmDispatchDelete,
      }),
    );

    expect(screen.getByText("确认删除该投送规则?")).toBeDefined();
    expect(screen.getByText(/删除后到点不再触发/)).toBeDefined();

    const dialog = screen
      .getByText("确认删除该投送规则?")
      .closest("[role='alertdialog']");
    fireEvent.click(
      within((dialog ?? document.body) as HTMLElement).getByRole("button", {
        name: "删除",
      }),
    );

    expect(onConfirmDispatchDelete).toHaveBeenCalledTimes(1);
  });
});

describe("AXY-32 新建投送弹窗交互", () => {
  it("dispatchCreateOpen=true 呈现新建弹窗,填写后提交携载荷上抛 onSubmitDispatchCreate", () => {
    const onSubmitDispatchCreate = vi.fn();
    renderPanel(
      baseProps({ dispatchCreateOpen: true, onSubmitDispatchCreate }),
    );

    const dialog = screen
      .getAllByText("新建定时投送")
      .map((node) => node.closest("[role='alertdialog']"))
      .find((node): node is HTMLElement => node !== null) as HTMLElement;
    fireEvent.change(within(dialog).getByLabelText("内容"), {
      target: { value: "到点提醒用户复习" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "创建并启用" }));

    expect(onSubmitDispatchCreate).toHaveBeenCalledWith({
      scheduleSpec: { mode: "daily", time: "08:00" },
      actionType: "greet",
      contentText: "到点提醒用户复习",
      enabled: true,
    });
  });

  it("内容文本为空时提交钮禁用(BR-5 内容必填)", () => {
    renderPanel(baseProps({ dispatchCreateOpen: true }));

    const dialog = screen
      .getAllByText("新建定时投送")
      .map((node) => node.closest("[role='alertdialog']"))
      .find((node): node is HTMLElement => node !== null) as HTMLElement;

    expect(
      within(dialog).getByRole("button", { name: "创建并启用" }),
    ).toHaveProperty("disabled", true);
  });
});

// ── 变异加固组(新增用例):选中项装配/占位边界/撤发布/取消弹窗/删除失败条 ──

describe("面板加固(变异加固)", () => {
  it("多项清单:编辑区装配的是选中项的值", () => {
    renderPanel(
      baseProps({
        agents: [AGENT, { ...AGENT, id: "agt-2", name: "示例 agent 乙" }],
        selectedId: "agt-2",
        draft: { ...AGENT, id: "agt-2", name: "示例 agent 乙" },
      }),
    );

    expect((screen.getByLabelText("名称") as HTMLInputElement).value).toBe(
      "示例 agent 乙",
    );
  });

  it("未持久占位(createdAt 为空)不呈现投送区段", () => {
    const placeholder: AdminAgentView = { ...AGENT, createdAt: "" };
    renderPanel(baseProps({ agents: [placeholder], draft: placeholder }));

    expect(screen.queryByTestId("dispatch-section")).toBeNull();
  });

  it("已发布 agent 点「取消对外发布」直传目标态 false", () => {
    const onTogglePublish = vi.fn();
    renderPanel(baseProps({ onTogglePublish }));

    fireEvent.click(screen.getByRole("button", { name: "取消对外发布" }));

    expect(onTogglePublish).toHaveBeenCalledWith(false);
  });

  it("agent 删除确认弹窗:取消上抛 onCancelDelete 且状态不变", () => {
    const onCancelDelete = vi.fn();
    renderPanel(baseProps({ pendingDeleteId: "agt-1", onCancelDelete }));

    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancelDelete).toHaveBeenCalledTimes(1);
  });

  it("dispatchDeleteError 失败条呈现于删除弹窗内,确认钮在途禁用", () => {
    renderPanel(
      baseProps({
        pendingDispatchDeleteId: "r-1",
        dispatchDeleteError: true,
        dispatchDeleting: true,
      }),
    );

    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("删除失败,请重试")).toBeDefined();
    expect(within(dialog).getByRole("button", { name: "删除" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});

describe("系统预定义更新提示与确认弹窗(AXY-66)", () => {
  const PRESET_UPDATE_AGENT: AdminAgentView = {
    ...AGENT,
    isPreset: true,
    presetUpdateAvailable: true,
    modelConfigId: "cfg-1",
    memoryEnabled: true,
  };

  it("不一致的属主预定义实例呈现更新标识与按钮,点击开确认弹窗", () => {
    const props = baseProps({
      agents: [PRESET_UPDATE_AGENT],
      draft: PRESET_UPDATE_AGENT,
    });
    renderPanel(props);

    expect(screen.getByText("系统定义有更新")).toBeDefined();
    const updateButton = screen.getByRole("button", {
      name: "更新为系统预定义配置",
    });
    fireEvent.click(updateButton);

    expect(props.onRequestPresetUpdate).toHaveBeenCalledTimes(1);
  });

  it("配置一致的预定义实例不呈现更新标识与按钮", () => {
    renderPanel(
      baseProps({
        agents: [PRESET_UPDATE_AGENT],
        draft: PRESET_UPDATE_AGENT,
      }),
    );
    expect(screen.getByText("系统定义有更新")).toBeDefined();
    cleanup();

    const consistent: AdminAgentView = {
      ...PRESET_UPDATE_AGENT,
      presetUpdateAvailable: false,
    };
    renderPanel(baseProps({ agents: [consistent], draft: consistent }));

    expect(screen.queryByText("系统定义有更新")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "更新为系统预定义配置" }),
    ).toBeNull();
  });

  it("非属主只读项不呈现更新标识与按钮", () => {
    renderPanel(
      baseProps({
        agents: [PRESET_UPDATE_AGENT],
        draft: PRESET_UPDATE_AGENT,
      }),
    );
    expect(screen.getByText("系统定义有更新")).toBeDefined();
    cleanup();

    const readonly: AdminAgentView = {
      ...PRESET_UPDATE_AGENT,
      editable: false,
    };
    renderPanel(baseProps({ agents: [readonly], draft: readonly }));

    expect(screen.queryByText("系统定义有更新")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "更新为系统预定义配置" }),
    ).toBeNull();
  });

  it("普通 agent 即使带更新标记也不呈现更新入口", () => {
    renderPanel(
      baseProps({
        agents: [PRESET_UPDATE_AGENT],
        draft: PRESET_UPDATE_AGENT,
      }),
    );
    expect(screen.getByText("系统定义有更新")).toBeDefined();
    cleanup();

    const normal: AdminAgentView = {
      ...AGENT,
      presetUpdateAvailable: true,
    };
    renderPanel(baseProps({ agents: [normal], draft: normal }));

    expect(screen.queryByText("系统定义有更新")).toBeNull();
  });

  it("确认弹窗打开时呈现固定警示文案并直转确定/取消回调", () => {
    const props = baseProps({
      agents: [PRESET_UPDATE_AGENT],
      draft: PRESET_UPDATE_AGENT,
      pendingPresetUpdate: true,
    });
    renderPanel(props);

    expect(
      screen.getByText(
        "更新为系统预定义配置将覆盖你的配置且无法恢复，确定吗？",
      ),
    ).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(props.onConfirmPresetUpdate).toHaveBeenCalledTimes(1);
    expect(props.onCancelPresetUpdate).toHaveBeenCalledTimes(1);
  });
});
