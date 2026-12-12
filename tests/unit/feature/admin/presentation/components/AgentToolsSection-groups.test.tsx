/**
 * AgentToolsSection 组级勾选测试(F5 大改,纯 props 驱动):组行呈现
 * (组名代表全部成员)、组级勾选回调、单成员复选框不再出现(BR-5 不可
 * 单勾);非组工具保留逐工具勾选。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentToolsSection from "@/feature/admin/presentation/components/AgentToolsSection";
import {
  type AdminToolGroupView,
  type AdminToolView,
  TOOL_GROUP_CALENDAR_CRUD,
} from "@/feature/tool/validation";
import adminMessages from "@/share/locales/zh-CN/admin.json";

afterEach(cleanup);

const GROUP_TOOL_A: AdminToolView = {
  id: "tool-1",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "",
  enabled: true,
  toolGroupKey: TOOL_GROUP_CALENDAR_CRUD,
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const PLAIN_TOOL: AdminToolView = {
  id: "tool-9",
  category: "mcp",
  key: null,
  name: "代码运行器",
  description: "",
  enabled: true,
  toolGroupKey: null,
  isTeamDeveloped: false,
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

function renderSection(
  overrides: Partial<Parameters<typeof AgentToolsSection>[0]> = {},
) {
  const onToggleGroup = vi.fn();
  const onToggleTool = vi.fn();
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AgentToolsSection
        tools={[GROUP_TOOL_A, PLAIN_TOOL]}
        groups={[GROUP]}
        selectedToolIds={new Set(["tool-1"])}
        selectedGroupKeys={new Set([TOOL_GROUP_CALENDAR_CRUD])}
        disabled={false}
        onToggleTool={onToggleTool}
        onToggleGroup={onToggleGroup}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
  return { onToggleGroup, onToggleTool };
}

describe("AgentToolsSection 组级勾选(S-13)", () => {
  it("组行以组名呈现且为勾选态", () => {
    renderSection();

    expect(screen.getByText("日程CRUD")).toBeDefined();
    const groupRow = screen.getByRole("checkbox", { name: /日程CRUD/ });
    expect((groupRow as HTMLInputElement).checked).toBe(true);
  });

  it("组员不再单独呈现复选框(BR-5 不可单勾)", () => {
    renderSection();

    expect(
      screen.queryByRole("checkbox", { name: /日历查询/ }),
    ).toBeNull();
  });

  it("点击组勾选 → onToggleGroup 收组键与目标态", () => {
    const { onToggleGroup } = renderSection();

    fireEvent.click(screen.getByRole("checkbox", { name: /日程CRUD/ }));

    expect(onToggleGroup).toHaveBeenCalledWith(TOOL_GROUP_CALENDAR_CRUD, false);
  });

  it("非组工具仍逐工具勾选", () => {
    const { onToggleTool } = renderSection();

    fireEvent.click(screen.getByRole("checkbox", { name: /代码运行器/ }));

    expect(onToggleTool).toHaveBeenCalledWith("tool-9", true);
  });
});
