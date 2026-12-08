/**
 * AgentToolsSection 区段测试(纯 props 驱动):启用工具复选呈现与勾选
 * 回调、未启用残留绑定禁选态与提示、空态;整组替换提交归 store 编排轨。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AgentToolsSection from "@/features/admin/components/AgentToolsSection";
import type { AdminToolView } from "@/validation/admin";
import adminMessages from "@/locales/zh-CN/admin.json";

afterEach(cleanup);

const ENABLED_TOOL: AdminToolView = {
  id: "tool-2",
  category: "mcp",
  key: null,
  name: "代码运行器",
  description: "",
  enabled: true,
  isTeamDeveloped: false,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

const STALE_BOUND_TOOL: AdminToolView = {
  id: "tool-3",
  category: "internal",
  key: "calendar_query",
  name: "日历查询",
  description: "",
  enabled: false,
  isTeamDeveloped: true,
  connectionConfig: null,
  hasCredential: false,
  createdAt: "2026-12-08T10:00:00",
  updatedAt: "2026-12-08T10:00:00",
};

function renderSection(
  overrides: Partial<Parameters<typeof AgentToolsSection>[0]> = {},
) {
  const onToggleTool = vi.fn();
  render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AgentToolsSection
        tools={[ENABLED_TOOL, STALE_BOUND_TOOL]}
        selectedToolIds={new Set(["tool-3"])}
        disabled={false}
        onToggleTool={onToggleTool}
        {...overrides}
      />
    </NextIntlClientProvider>,
  );
  return onToggleTool;
}

describe("AgentToolsSection 工具区段", () => {
  it("启用工具呈现复选项,勾选触发 onToggleTool(工具 id 与目标态)", () => {
    const onToggleTool = renderSection();

    // 包裹 label 含分类徽标文案,可及名以工具名前缀匹配
    fireEvent.click(
      screen.getByRole("checkbox", { name: /代码运行器/ }),
    );

    expect(onToggleTool).toHaveBeenCalledWith("tool-2", true);
  });

  it("未启用残留绑定呈禁选态且保持勾选", () => {
    renderSection();

    const checkbox = screen.getByRole("checkbox", {
      name: /日历查询/,
    }) as HTMLInputElement;
    expect(checkbox.checked).toBe(true);
    expect(checkbox.disabled).toBe(true);
  });

  it("残留禁用绑定在场时呈现踢出提示文案", () => {
    renderSection();

    expect(
      screen.getByText("以下工具已被禁用,保存后将从该 Agent 踢出"),
    ).toBeDefined();
  });

  it("无可用工具呈现空态文案", () => {
    renderSection({ tools: [], selectedToolIds: new Set<string>() });

    expect(screen.getByText("暂无可用工具")).toBeDefined();
  });

  it("整表单禁用时复选框全部禁用", () => {
    renderSection({ disabled: true, selectedToolIds: new Set<string>() });

    const checkbox = screen.getByRole("checkbox", {
      name: /代码运行器/,
    }) as HTMLInputElement;
    expect(checkbox.disabled).toBe(true);
  });
});
