/**
 * 管理端侧栏菜单测试(路由桩):菜单项渲染与活跃判定——aria-current 与
 * 活跃样式随 pathname 翻转,非活跃项不携带页内锚。
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";

import AdminSidebar from "@/feature/admin/presentation/components/AdminSidebar";
import adminMessages from "@/share/locales/zh-CN/admin.json";

const navigation = vi.hoisted(() => ({
  pathname: "/admin",
}));

vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
}));

afterEach(() => {
  cleanup();
  navigation.pathname = "/admin";
});

function renderSidebar() {
  return render(
    <NextIntlClientProvider locale="zh-CN" messages={{ admin: adminMessages }}>
      <AdminSidebar />
    </NextIntlClientProvider>,
  );
}

describe("AdminSidebar 管理端侧栏菜单", () => {
  it("渲染全部菜单项并指向各自路由(含职位管理)", () => {
    renderSidebar();

    const agents = screen.getByText("Agent 设置");
    const modelConfigs = screen.getByText("模型配置");
    const tools = screen.getByText("工具管理");
    const positions = screen.getByText("职位管理");
    expect(agents.closest("a")?.getAttribute("href")).toBe("/admin");
    expect(modelConfigs.closest("a")?.getAttribute("href")).toBe(
      "/admin/model-configs",
    );
    expect(tools.closest("a")?.getAttribute("href")).toBe("/admin/tools");
    expect(positions.closest("a")?.getAttribute("href")).toBe(
      "/admin/positions",
    );
  });

  it("pathname 命中菜单路由时该项 aria-current 置 page 且呈活跃样式", () => {
    navigation.pathname = "/admin/model-configs";
    renderSidebar();

    const active = screen.getByText("模型配置").closest("a");
    expect(active?.getAttribute("aria-current")).toBe("page");
    expect(active?.className).toContain("bg-sidebar-accent");
    expect(active?.className).not.toContain("text-sidebar-foreground/80");

    const inactive = screen.getByText("Agent 设置").closest("a");
    expect(inactive?.getAttribute("aria-current")).toBeNull();
    expect(inactive?.className).toContain("text-sidebar-foreground/80");
  });

  it("pathname 为子路径时无项活跃", () => {
    navigation.pathname = "/other";
    renderSidebar();

    expect(
      screen.getByText("Agent 设置").closest("a")?.className,
    ).not.toContain("font-medium");
    expect(
      screen.getByText("模型配置").closest("a")?.getAttribute("aria-current"),
    ).toBeNull();
  });
});
