/**
 * Agent 管理主从面板测试(纯 props 驱动):清单/空态/装载失败呈现、编辑
 * 区装配配置表单、未保存改动条、保存/删除回调与确认层;store 编排归
 * stores/admin.test.ts,真实链路归接口轨与 e2e 轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentManagerPanel from "@/features/admin/components/AgentManagerPanel";
import type { AdminAgentView } from "@/validation/admin";
import { AGENT_CHAT_CONFIG_DEFAULTS } from "@/features/admin/utils";
import adminMessages from "@/locales/zh-CN/admin.json";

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
    deleting: false,
    deleteError: false,
    fieldErrors: new Set<string>(),
    loadError: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDraftChange: vi.fn(),
    onToggleTool: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onDelete: vi.fn(),
    onRetry: vi.fn(),
    publishing: false,
    publishError: false,
    pendingPublish: null,
    onTogglePublish: vi.fn(),
    onConfirmPublish: vi.fn(),
    onCancelPublish: vi.fn(),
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

    expect(screen.getByText("从左侧选择一个 Agent,或新建一个")).toBeDefined();
  });

  it("过渡态:选中项缺失但有草稿:呈现空态引导", () => {
    renderPanel(baseProps({ selectedId: null, draft: AGENT }));

    expect(screen.getByText("从左侧选择一个 Agent,或新建一个")).toBeDefined();
  });

  it("草稿缺失:呈现空态引导", () => {
    renderPanel(baseProps({ draft: null }));

    expect(screen.getByText("从左侧选择一个 Agent,或新建一个")).toBeDefined();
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

  it("删除经确认层:确认后回调 onDelete", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "删除" }));

    expect(props.onDelete).toHaveBeenCalledTimes(1);
  });

  it("删除确认后确认层关闭", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "删除",
      }),
    );

    expect(screen.queryByRole("alertdialog")).toBeNull();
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

  it("新建入口:点击触发 onCreate", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "新建 Agent" }));

    expect(props.onCreate).toHaveBeenCalledTimes(1);
  });

  it("清单项点击触发 onSelect", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByText("示例 agent 甲"));

    expect(props.onSelect).toHaveBeenCalledWith("agt-1");
  });

  it("只读项呈现只读标记,可编辑项呈现可编辑标记与创建时间", () => {
    renderPanel(
      baseProps({
        agents: [AGENT, { ...AGENT, id: "agt-2", editable: false, name: "乙" }],
        selectedId: "agt-1",
      }),
    );

    expect(screen.getByText("可编辑")).toBeDefined();
    expect(screen.getByText("只读")).toBeDefined();
    expect(
      screen.getAllByText("创建于 2026-12-01T10:00:00").length,
    ).toBeGreaterThan(0);
    const editableBadge = screen.getByText("可编辑");
    expect(editableBadge.className).toContain("bg-primary/15");
    expect(screen.getByText("只读").className).toContain("bg-muted");
  });

  it("清单选中项高亮主色,未选中项描边透明", () => {
    renderPanel(
      baseProps({
        agents: [AGENT, { ...AGENT, id: "agt-2", name: "乙" }],
        selectedId: "agt-1",
      }),
    );

    const items = screen.getAllByText("创建于 2026-12-01T10:00:00");
    const activeItem = items[0]?.closest("button");
    const inactiveItem = items[1]?.closest("button");
    expect(activeItem?.className).toContain("border-primary");
    expect(activeItem?.className).toContain("bg-accent");
    expect(inactiveItem?.className).toContain("border-transparent");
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

  it("保存失败与删除失败条就地呈现", () => {
    renderPanel(baseProps({ saveError: true, deleteError: true }));

    expect(screen.getByText("保存失败,请稍后重试")).toBeDefined();
    expect(screen.getByText("删除失败,请重试")).toBeDefined();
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

  it("删除确认层取消:仅关闭不触发删除,描述含名称", () => {
    const props = baseProps();
    renderPanel(props);

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(within(dialog).getByText("确认删除该 Agent?")).toBeDefined();
    expect(
      within(dialog).getByText(
        "将删除「示例 agent 甲」,其全部会话记录一并移除,不可恢复。",
      ),
    ).toBeDefined();
    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));

    expect(props.onDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("删除进行中:确认按钮禁用防双发", () => {
    renderPanel(baseProps({ deleting: true }));

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      (
        within(dialog).getByRole("button", {
          name: "删除",
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(true);
  });

  it("删除确认层经 Escape 关闭", () => {
    renderPanel(baseProps());

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });

    expect(screen.queryByRole("alertdialog")).toBeNull();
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

describe("发布域(AXY-26 平台角色发布管理)", () => {
  const AGENT_UNPUBLISHED: AdminAgentView = { ...AGENT, published: false };

  it("清单行呈现发布状态徽标(缺省=已发布,false=未发布)", () => {
    renderPanel(baseProps());

    expect(screen.getByText("已发布")).toBeDefined();

    cleanup();
    renderPanel(
      baseProps({ agents: [AGENT_UNPUBLISHED], draft: AGENT_UNPUBLISHED }),
    );
    expect(screen.getByText("未发布")).toBeDefined();
  });

  it("操作条发布钮按当前态翻转:已发布呈「取消对外发布」,未发布呈「对外发布」", () => {
    renderPanel(baseProps());
    expect(
      screen.getByRole("button", { name: "取消对外发布" }),
    ).toBeDefined();

    cleanup();
    renderPanel(
      baseProps({ agents: [AGENT_UNPUBLISHED], draft: AGENT_UNPUBLISHED }),
    );
    expect(screen.getByRole("button", { name: "对外发布" })).toBeDefined();
  });

  it("未持久占位(createdAt 为空)不呈现发布钮", () => {
    const placeholder: AdminAgentView = { ...AGENT_UNPUBLISHED, createdAt: "" };
    renderPanel(
      baseProps({ agents: [placeholder], draft: placeholder }),
    );

    expect(screen.queryByRole("button", { name: "对外发布" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "取消对外发布" }),
    ).toBeNull();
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
    renderPanel(
      baseProps({ pendingPublish: true, onConfirmPublish }),
    );

    expect(screen.getByText("确认对外发布该 Agent?")).toBeDefined();
    expect(screen.getByText(/将出现在所有用户的角色列表中/)).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "对外发布" }));
    expect(onConfirmPublish).toHaveBeenCalledTimes(1);
  });

  it("取消发布方向弹窗文案对应,取消钮转 onCancelPublish 且状态不变", () => {
    const onCancelPublish = vi.fn();
    renderPanel(
      baseProps({ pendingPublish: false, onCancelPublish }),
    );

    expect(screen.getByText("确认取消对外发布?")).toBeDefined();
    expect(screen.getByText(/将从用户角色列表中撤下/)).toBeDefined();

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

  it("弹窗关(pendingPublish 为 null)不呈现风险弹窗", () => {
    renderPanel(baseProps({ pendingPublish: null }));

    expect(screen.queryByText("确认对外发布该 Agent?")).toBeNull();
    expect(screen.queryByText("确认取消对外发布?")).toBeNull();
  });
});
