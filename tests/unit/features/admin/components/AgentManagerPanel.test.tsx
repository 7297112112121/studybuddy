/**
 * Agent 管理面板测试(props 驱动展示面):清单渲染与徽标、空态引导、
 * 只读禁用、修改态双栏对比、保存失败错误条与回调透传;状态机归 store,
 * 不在此测。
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

import AgentManagerPanel, {
  type AdminAgentItem,
} from "@/features/admin/components/AgentManagerPanel";
import adminMessages from "@/locales/zh-CN/admin.json";

afterEach(() => {
  cleanup();
});

const EDITABLE_AGENT: AdminAgentItem = {
  id: "agt-1",
  name: "示例 agent 甲",
  systemPrompt: "第一行\n第二行",
  createdAt: "2026-12-01",
  editable: true,
};

const READONLY_AGENT: AdminAgentItem = {
  id: "agt-2",
  name: "示例 agent 丙",
  systemPrompt: "只读提示词",
  createdAt: "2026-11-28",
  editable: false,
};

function renderPanel(overrides: Partial<Parameters<typeof AgentManagerPanel>[0]> = {}) {
  const props: Parameters<typeof AgentManagerPanel>[0] = {
    agents: [EDITABLE_AGENT],
    selectedId: "agt-1",
    draftName: EDITABLE_AGENT.name,
    draftPrompt: EDITABLE_AGENT.systemPrompt,
    saveError: false,
    deleting: false,
    deleteError: false,
    nameError: false,
    loadError: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onNameChange: vi.fn(),
    onPromptChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onDelete: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
  const view = render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <div className="h-[560px]">
        <AgentManagerPanel {...props} />
      </div>
    </NextIntlClientProvider>,
  );
  return { ...view, props };
}

describe("AgentManagerPanel 面板呈现", () => {
  it("清单渲染名称/创建时间与可编辑徽标", () => {
    renderPanel({ agents: [EDITABLE_AGENT, READONLY_AGENT] });

    expect(screen.getByText("示例 agent 甲")).toBeDefined();
    expect(screen.getByText("示例 agent 丙")).toBeDefined();
    expect(screen.getByText("可编辑")).toBeDefined();
    expect(screen.getByText("只读")).toBeDefined();
    expect(screen.getByText("创建于 2026-12-01")).toBeDefined();
  });

  it("空清单与无选中呈现空态引导", () => {
    renderPanel({ agents: [], selectedId: null });

    expect(screen.getByText("暂无 Agent")).toBeDefined();
    expect(screen.getByText("从左侧选择一个 Agent,或新建一个")).toBeDefined();
  });

  it("选中可编辑项呈现名称与提示词输入及保存/放弃操作", () => {
    renderPanel();

    expect(screen.getByLabelText("名称")).toBeDefined();
    expect(screen.getByLabelText("系统提示词")).toBeDefined();
    expect(screen.getByRole("button", { name: "保存" })).toBeDefined();
    expect(screen.getByRole("button", { name: "放弃" })).toBeDefined();
  });

  it("选中只读项:名称转文本、编辑器禁用、无操作栏", () => {
    renderPanel({
      agents: [READONLY_AGENT],
      selectedId: "agt-2",
      draftName: READONLY_AGENT.name,
      draftPrompt: READONLY_AGENT.systemPrompt,
    });

    const prompt = screen.getByLabelText("系统提示词") as HTMLTextAreaElement;
    expect(prompt.disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "保存" })).toBeNull();
    expect(screen.queryByRole("button", { name: "放弃" })).toBeNull();
  });

  it("编辑输入一字符不切换对比视图,编辑器保持可输入", () => {
    const { props } = renderPanel();

    fireEvent.change(screen.getByLabelText("系统提示词"), {
      target: { value: "第一行\n第二行x" },
    });

    // 受控组件:value 回写经 store 闭环(见 store 与 Client 测试),此处
    // 断言输入链路透传且编辑器不被对比视图抢占
    expect(props.onPromptChange).toHaveBeenCalledWith("第一行\n第二行x");
    const editor = screen.getByLabelText("系统提示词") as HTMLTextAreaElement;
    expect(editor.tagName).toBe("TEXTAREA");
    expect(screen.queryByText("修改前")).toBeNull();
  });

  it("草稿偏离原值时点对比呈现双栏,返回编辑回到编辑器", () => {
    renderPanel({ draftPrompt: "第一行\n改过的第二行" });

    fireEvent.click(screen.getByRole("button", { name: "对比" }));

    expect(screen.getByText("修改前")).toBeDefined();
    expect(screen.getByText("修改后")).toBeDefined();
    expect(screen.getByText("改过的第二行")).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "返回编辑" }));

    expect(
      (screen.getByLabelText("系统提示词") as HTMLTextAreaElement).tagName,
    ).toBe("TEXTAREA");
  });

  it("草稿还原后对比视图自动收起回编辑器", () => {
    const view = renderPanel({ draftPrompt: "第一行\n改过的第二行" });

    fireEvent.click(screen.getByRole("button", { name: "对比" }));
    expect(screen.getByText("修改前")).toBeDefined();

    view.rerender(
      <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
        <div className="h-[560px]">
          <AgentManagerPanel
            agents={[EDITABLE_AGENT]}
            selectedId="agt-1"
            draftName={EDITABLE_AGENT.name}
            draftPrompt={EDITABLE_AGENT.systemPrompt}
            saveError={false}
            deleting={false}
            deleteError={false}
            nameError={false}
            loadError={false}
            onSelect={vi.fn()}
            onCreate={vi.fn()}
            onNameChange={vi.fn()}
            onPromptChange={vi.fn()}
            onSave={vi.fn()}
            onDiscard={vi.fn()}
            onDelete={vi.fn()}
            onRetry={vi.fn()}
          />
        </div>
      </NextIntlClientProvider>,
    );

    expect(
      (screen.getByLabelText("系统提示词") as HTMLTextAreaElement).tagName,
    ).toBe("TEXTAREA");
    expect(screen.queryByText("修改前")).toBeNull();
  });

  it("中段删除走 LCS 行级对齐:仅删除行标变更,未变行不带变更标", () => {
    const agent = {
      ...EDITABLE_AGENT,
      systemPrompt: "第一行\n第二行\n第三行\n第四行",
    };
    renderPanel({
      agents: [agent],
      draftPrompt: "第一行\n第三行\n第四行",
    });

    fireEvent.click(screen.getByRole("button", { name: "对比" }));

    // 未变行在两列各出现一次且不带变更标(同位对比会把第三/四行错标)
    for (const line of ["第一行", "第三行", "第四行"]) {
      const cells = screen.getAllByText(line);
      expect(cells).toHaveLength(2);
      for (const cell of cells) {
        expect(cell.className).not.toContain("bg-destructive");
      }
    }
    // 删除行仅在修改前列出现且带变更标
    const removed = screen.getAllByText("第二行");
    expect(removed).toHaveLength(1);
    expect(removed[0]?.className).toContain("bg-destructive");
  });

  it("保存失败标记呈现错误条", () => {
    renderPanel({ saveError: true });

    expect(screen.getByText("保存失败,请稍后重试")).toBeDefined();
  });

  it("装载失败呈现清单错误条,点重试回调 onRetry", () => {
    const { props } = renderPanel({ loadError: true, agents: [], selectedId: null });

    expect(screen.getByText("清单加载失败")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));
    expect(props.onRetry).toHaveBeenCalledTimes(1);
  });

  it("空名校验标记在名称输入下呈现必填提示", () => {
    renderPanel({ nameError: true });

    expect(screen.getByText("请填写 agent 名称")).toBeDefined();
  });
});

describe("AgentManagerPanel 回调透传", () => {
  it("点清单项回调 onSelect", () => {
    const { props } = renderPanel({ agents: [EDITABLE_AGENT, READONLY_AGENT] });

    fireEvent.click(screen.getByText("示例 agent 丙"));

    expect(props.onSelect).toHaveBeenCalledWith("agt-2");
  });

  it("点新建回调 onCreate", () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "新建 Agent" }));

    expect(props.onCreate).toHaveBeenCalledTimes(1);
  });

  it("点保存/放弃回调 onSave/onDiscard", () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("button", { name: "放弃" }));

    expect(props.onSave).toHaveBeenCalledTimes(1);
    expect(props.onDiscard).toHaveBeenCalledTimes(1);
  });

  it("提示词输入回调 onPromptChange", () => {
    const { props } = renderPanel();

    fireEvent.change(screen.getByLabelText("系统提示词"), {
      target: { value: "新的提示词" },
    });

    expect(props.onPromptChange).toHaveBeenCalledWith("新的提示词");
  });
});

describe("AgentManagerPanel 删除入口与确认层", () => {
  it("可编辑选中项呈现删除钮", () => {
    renderPanel();

    expect(screen.getByRole("button", { name: "删除" })).toBeDefined();
  });

  it("只读选中项无删除钮", () => {
    renderPanel({
      agents: [READONLY_AGENT],
      selectedId: "agt-2",
      draftName: READONLY_AGENT.name,
      draftPrompt: READONLY_AGENT.systemPrompt,
    });

    expect(screen.queryByRole("button", { name: "删除" })).toBeNull();
  });

  it("点删除呈现确认层:标题与描述含 agent 名,取消收起不发删除回调", () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "删除" }));

    const dialog = screen.getByRole("alertdialog");
    expect(screen.getByText("确认删除该 Agent?")).toBeDefined();
    expect(
      screen.getByText(/将删除「示例 agent 甲」/),
    ).toBeDefined();

    fireEvent.click(within(dialog).getByRole("button", { name: "取消" }));

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(props.onDelete).not.toHaveBeenCalled();
  });

  it("确认层点删除确认钮:onDelete 调用且确认层收起", () => {
    const { props } = renderPanel();

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "删除" }));

    expect(props.onDelete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("删除进行中确认钮禁用,点击不发删除回调", () => {
    const { props } = renderPanel({ deleting: true });

    fireEvent.click(screen.getByRole("button", { name: "删除" }));
    const confirmButton = within(screen.getByRole("alertdialog")).getByRole(
      "button",
      { name: "删除" },
    );
    expect(confirmButton.hasAttribute("disabled")).toBe(true);
    fireEvent.click(confirmButton);

    expect(props.onDelete).not.toHaveBeenCalled();
  });

  it("删除失败标记呈现失败条", () => {
    renderPanel({ deleteError: true });

    expect(screen.getByText("删除失败,请重试")).toBeDefined();
  });
});
