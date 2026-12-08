/**
 * ToolPanel 面板测试(纯 props 驱动):清单分类/启用徽标、内部工具只读
 * 详情与启停、mcp 编辑表单与 transport 切换、新建占位提示、禁用确认弹窗
 * 名单与确认/取消回调、空态与装载失败;store 编排归 stores 测试轨。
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

import ToolPanel from "@/features/admin/components/ToolPanel";
import type { ToolDraft } from "@/features/admin/utils";
import { toolDraftFromView } from "@/features/admin/utils";
import type { AdminToolView } from "@/validation/admin";
import adminMessages from "@/locales/zh-CN/admin.json";

afterEach(cleanup);

const INTERNAL_TOOL: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "查询用户日历空闲时段",
  enabled: true,
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const MCP_TOOL: AdminToolView = {
  id: "tool-2",
  category: "mcp",
  key: null,
  name: "代码运行器",
  description: "stdio 形态 mcp 工具",
  enabled: false,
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

const MCP_DRAFT: ToolDraft = toolDraftFromView(MCP_TOOL);

type PanelProps = Parameters<typeof ToolPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    tools: [INTERNAL_TOOL, MCP_TOOL],
    selectedId: "tool-2",
    draft: MCP_DRAFT,
    fieldErrors: new Set<string>(),
    saveError: false,
    loadError: false,
    toggling: false,
    kickAgents: null,
    kickLoading: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDraftChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onToggle: vi.fn(),
    onConfirmKick: vi.fn(),
    onCancelKick: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  };
}

function renderPanel(props: PanelProps) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <ToolPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("ToolPanel 清单区", () => {
  it("清单项呈现名称、分类徽标与启用状态徽标", () => {
    renderPanel(baseProps());
    // 徽标断言收窄到清单区:详情区开关标签会复用「已启用/未启用」文案
    const list = within(screen.getByTestId("tool-list"));

    expect(list.getByText("日历查询")).toBeDefined();
    expect(list.getByText("代码运行器")).toBeDefined();
    expect(list.getByText("内部")).toBeDefined();
    expect(list.getByText("MCP")).toBeDefined();
    expect(list.getByText("已启用")).toBeDefined();
    expect(list.getByText("未启用")).toBeDefined();
  });

  it("清单装载失败呈现错误条,点击重试触发 onRetry", () => {
    const onRetry = vi.fn();
    renderPanel(
      baseProps({
        loadError: true,
        tools: [],
        selectedId: null,
        draft: null,
        onRetry,
      }),
    );

    expect(screen.getByText("工具清单加载失败")).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "重试" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("空清单呈现空态文案", () => {
    renderPanel(
      baseProps({
        tools: [],
        selectedId: null,
        draft: null,
        loadError: false,
      }),
    );

    expect(screen.getByText("暂无工具")).toBeDefined();
  });
});

describe("ToolPanel 内部工具详情", () => {
  it("内部工具只读详情:名称/key/只读提示在场,不渲染编辑输入", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
      }),
    );

    expect(screen.getByText("calendar_query")).toBeDefined();
    expect(
      screen.getByText("系统内部工具仅可启用/禁用,不可编辑"),
    ).toBeDefined();
    expect(screen.queryByLabelText("名称")).toBeNull();
  });

  it("内部工具启停开关切换触发 onToggle(携带工具视图与目标状态)", () => {
    const onToggle = vi.fn();
    renderPanel(
      baseProps({
        selectedId: "tool-1",
        draft: toolDraftFromView(INTERNAL_TOOL),
        onToggle,
      }),
    );

    fireEvent.click(screen.getByRole("switch", { name: "已启用" }));

    expect(onToggle).toHaveBeenCalledWith(INTERNAL_TOOL, false);
  });
});

describe("ToolPanel mcp 工具表单", () => {
  it("stdio 工具详情呈现启动命令字段,HTTP 专属字段不在场", () => {
    renderPanel(baseProps());

    expect(screen.getByLabelText("启动命令")).toBeDefined();
    expect(screen.queryByLabelText("服务地址")).toBeNull();
  });

  it("transport 切换经整对象上抛 HTTP 判别值,由受控草稿驱动换组", () => {
    const onDraftChange = vi.fn();
    renderPanel(baseProps({ onDraftChange }));

    fireEvent.change(screen.getByLabelText("传输方式"), {
      target: { value: "streamable_http" },
    });

    expect(onDraftChange).toHaveBeenCalledWith(
      expect.objectContaining({ transport: "streamable_http" }),
    );
  });

  it("HTTP 工具草稿呈现服务地址与请求头字段,stdio 专属字段不在场", () => {
    renderPanel(
      baseProps({
        draft: {
          ...MCP_DRAFT,
          transport: "streamable_http",
          url: "http://127.0.0.1:8080/mcp",
        },
      }),
    );

    expect(screen.getByLabelText("服务地址")).toBeDefined();
    expect(screen.getByLabelText("请求头(JSON)")).toBeDefined();
    expect(screen.queryByLabelText("启动命令")).toBeNull();
  });

  it("字段校验错误就地呈现:name 与 url 字段错误文案", () => {
    renderPanel(
      baseProps({
        fieldErrors: new Set(["name", "url"]),
        draft: { ...MCP_DRAFT, transport: "streamable_http" },
      }),
    );

    expect(screen.getByText("请填写工具名称")).toBeDefined();
    expect(screen.getByText("请填写服务地址")).toBeDefined();
  });

  it("新建占位呈现默认禁用提示,不渲染启停开关", () => {
    renderPanel(
      baseProps({
        selectedId: "tool-local-1",
        draft: toolDraftFromView(MCP_TOOL),
      }),
    );

    expect(
      screen.getByText("新工具创建后默认禁用,启用后方可配置到 Agent"),
    ).toBeDefined();
    // 团队标记开关在场;启停开关(已启用/未启用标签)不渲染
    expect(screen.getByRole("switch", { name: "本团队开发" })).toBeDefined();
    expect(screen.queryByRole("switch", { name: "已启用" })).toBeNull();
    expect(screen.queryByRole("switch", { name: "未启用" })).toBeNull();
  });

  it("保存失败呈现失败条", () => {
    renderPanel(baseProps({ saveError: true }));

    expect(screen.getByText("保存失败,请稍后重试")).toBeDefined();
  });
});

describe("ToolPanel 禁用确认弹窗", () => {
  it("kickAgents 非 null 时弹窗开,受影响 agent 名单逐行呈现", () => {
    renderPanel(
      baseProps({
        kickAgents: [
          { agentId: "agt-1", agentName: "示例 agent 甲" },
          { agentId: "agt-2", agentName: "示例 agent 乙" },
        ],
      }),
    );

    expect(screen.getByText("确认禁用并踢出该工具?")).toBeDefined();
    expect(screen.getByText("示例 agent 甲")).toBeDefined();
    expect(screen.getByText("示例 agent 乙")).toBeDefined();
    expect(
      screen.getByText(/重新启用不会自动复原,需逐个 Agent 重新配置/),
    ).toBeDefined();
  });

  it("确认踢出触发 onConfirmKick", () => {
    const onConfirmKick = vi.fn();
    renderPanel(
      baseProps({
        kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
        onConfirmKick,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "确认踢出" }));

    expect(onConfirmKick).toHaveBeenCalledTimes(1);
  });

  it("取消弹窗触发 onCancelKick", () => {
    const onCancelKick = vi.fn();
    renderPanel(
      baseProps({
        kickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
        onCancelKick,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "取消" }));

    expect(onCancelKick).toHaveBeenCalledTimes(1);
  });

  it("名单反查在途呈现查询中文案,确认钮禁用防双发", () => {
    renderPanel(
      baseProps({
        kickAgents: [],
        kickLoading: true,
      }),
    );

    expect(screen.getByText("正在查询受影响 Agent…")).toBeDefined();
    expect(
      (screen.getByRole("button", { name: "确认踢出" }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
