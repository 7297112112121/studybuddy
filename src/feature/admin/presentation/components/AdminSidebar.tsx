"use client";

/**
 * 管理端侧栏菜单(admin-console-layout 侧栏菜单区):菜单项渲染与活跃
 * 判定,本轮仅「Agent 设置」一项,后续管理页在此追加。
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { ROUTES } from "@/config/routes";

const MENU_ITEMS = [
  { href: ROUTES.admin, labelKey: "nav.agents" },
  { href: ROUTES.adminGradingBinding, labelKey: "nav.gradingBinding" },
  { href: ROUTES.adminBackground, labelKey: "nav.background" },
  { href: ROUTES.adminModelConfigs, labelKey: "nav.modelConfigs" },
  { href: ROUTES.adminTools, labelKey: "nav.tools" },
  { href: ROUTES.adminObservability, labelKey: "nav.observability" },
] as const;

export default function AdminSidebar() {
  const pathname = usePathname();
  const t = useTranslations("admin");

  return (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
      {MENU_ITEMS.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm transition-colors ${
              active
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 active:bg-sidebar-accent"
            }`}
          >
            {t(item.labelKey)}
          </Link>
        );
      })}
    </nav>
  );
}
