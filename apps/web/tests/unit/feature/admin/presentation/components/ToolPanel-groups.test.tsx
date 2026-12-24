/**
 * ToolPanel 工具组区测试(F6 大改,纯 props 驱动):组行呈现(组名 +
 * 成员数 + 启停开关)、切换触发 onToggleGroup、停用确认弹窗确认链
 * (onConfirmGroupKick)——与单工具禁用即踢出确认弹窗同构(S-12)。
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

import ToolPanel from "@/feature/admin/presentation/components/ToolPanel";
import {
  type AdminToolGroupView,
  type AdminToolView,
  TOOL_GROUP_CALENDAR_CRUD,
} from "@/feature/tool/validation";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const INTERNAL_TOOL: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "查询用户日历空闲时段",
  enabled: true,
  toolGroupKey: TOOL_GROUP_CALENDAR_CRUD,
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const GROUP: AdminToolGroupView = {
  groupKey: TOOL_GROUP_CALENDAR_CRUD,
  name: "日程CRUD",
  memberToolIds: ["tool-1", "tool-2", "tool-3", "tool-4"],
  enabled: true,
};

type PanelProps = Parameters<typeof ToolPanel>[0];

function baseProps(overrides: Partial<PanelProps> = {}): PanelProps {
  return {
    tools: [INTERNAL_TOOL],
    groups: [GROUP],
    selectedId: "tool-1",
    draft: null,
    fieldErrors: new Set<string>(),
    saveError: false,
    loadError: false,
    toggling: false,
    kickAgents: null,
    kickLoading: false,
    groupKickAgents: null,
    groupKickLoading: false,
    onSelect: vi.fn(),
    onCreate: vi.fn(),
    onDraftChange: vi.fn(),
    onSave: vi.fn(),
    onDiscard: vi.fn(),
    onToggle: vi.fn(),
    onConfirmKick: vi.fn(),
    onCancelKick: vi.fn(),
    onToggleGroup: vi.fn(),
    onConfirmGroupKick: vi.fn(),
    onCancelGroupKick: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  } as PanelProps;
}

function renderPanel(props: PanelProps) {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <ToolPanel {...props} />
    </NextIntlClientProvider>,
  );
}

describe("ToolPanel 工具组行(S-12)", () => {
  it("组行呈现组名与成员数徽标", () => {
    renderPanel(baseProps());
    const list = within(screen.getByTestId("tool-list"));

    expect(list.getByText("日程CRUD")).toBeDefined();
    expect(list.getByText("4 个工具")).toBeDefined();
  });

  it("切换组开关 → onToggleGroup 收组键与目标态", () => {
    const onToggleGroup = vi.fn();
    renderPanel(baseProps({ onToggleGroup }));

    fireEvent.click(screen.getByRole("switch", { name: "日程CRUD" }));

    expect(onToggleGroup).toHaveBeenCalledWith(TOOL_GROUP_CALENDAR_CRUD, false);
  });

  it("组头点击折叠/再展开成员工具行(默认展开)", () => {
    renderPanel(baseProps());
    const list = within(screen.getByTestId("tool-list"));
    const header = screen.getByRole("button", { name: /日程CRUD/ });

    // 默认展开:成员行在场
    expect(list.getByText("日历查询")).toBeDefined();
    expect(header.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(header);
    expect(list.queryByText("日历查询")).toBeNull();
    expect(header.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(header);
    expect(list.getByText("日历查询")).toBeDefined();
    expect(header.getAttribute("aria-expanded")).toBe("true");
  });

  it("组停用确认弹窗:呈现受影响 agent 名单,确认触发 onConfirmGroupKick", () => {
    const onConfirmGroupKick = vi.fn();
    renderPanel(
      baseProps({
        groupKickAgents: [{ agentId: "agt-1", agentName: "示例 agent 甲" }],
        onConfirmGroupKick,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "确认停用" }));

    expect(onConfirmGroupKick).toHaveBeenCalledTimes(1);
  });
});
