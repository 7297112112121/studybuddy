"use client";

/**
 * (app) 侧栏壳(ITEM-5 M-03):持有收缩状态,承载标题区(含收缩按钮,
 * D-01 图标条形态)与菜单;宽度随状态切换(展开 w-60 / 收起 w-16)。
 */
import { PanelLeftClose } from "lucide-react";

import { Button } from "@/components/ui/button";

import { AppSidebar } from "./AppSidebar";
import { useSidebarCollapsed } from "./use-sidebar-collapsed";

export function AppSidebarShell() {
  const { collapsed, toggle } = useSidebarCollapsed();
  // TODO(ITEM-5 AC-1): 收缩按钮点击切换;收起态为图标条(标题区仅图标,
  // 菜单项呈图标,AppSidebar 随 collapsed 变体);骨架期恒展开形态。
  return (
    <aside
      className={`flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] ${
        collapsed ? "w-16" : "w-60"
      }`}
    >
      <div className="flex h-16 shrink-0 items-center justify-between px-4">
        <span
          className={`text-sm font-semibold tracking-wide ${
            collapsed ? "hidden" : ""
          }`}
        >
          项目管理
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={collapsed ? "展开菜单栏" : "收起菜单栏"}
          onClick={toggle}
        >
          <PanelLeftClose className="size-4" />
        </Button>
      </div>
      <AppSidebar collapsed={collapsed} />
    </aside>
  );
}
