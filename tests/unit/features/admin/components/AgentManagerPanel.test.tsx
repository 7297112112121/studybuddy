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
import type { AdminAgentView } from "@/app/api/admin/response";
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
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onDelete: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
}

function renderPanel(props: PanelProps) {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AgentManagerPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("AgentManagerPanel 主从面板", () => {
  it("无选中项呈现空态引导", () => {
    renderPanel(
      baseProps({ selectedId: null, draft: null }),
    );

    expect(screen.getByText("从左侧选择一个 Agent,或新建一个")).toBeDefined();
  });

  it("选中项呈现编辑区:名称输入值与配置表单在场", () => {
    renderPanel(baseProps());

    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).value,
    ).toBe("示例 agent 甲");
    expect(screen.getByRole("button", { name: "保存" })).toBeDefined();
  });

  it("草稿偏离选中项 → 呈现未保存改动条与放弃快捷入口", () => {
    renderPanel(
      baseProps({
        draft: { ...AGENT, systemPrompt: "改过" },
      }),
    );

    expect(screen.getByText("有未保存改动")).toBeDefined();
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

  it("只读项禁用编辑:name 输入不可用且无保存钮", () => {
    renderPanel(
      baseProps({
        agents: [{ ...AGENT, editable: false }],
      }),
    );

    expect(
      (screen.getByLabelText("名称") as HTMLInputElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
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
