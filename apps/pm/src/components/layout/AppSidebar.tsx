"use client";

/**
 * (app) 侧栏菜单(UI-5→ITEM-5):菜单项渲染与活跃判定;无 i18n(D-12),
 * 文案直书。收起态呈图标条(AC-1,D-01)。
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Files, Hash, KeyRound, UserRound } from "lucide-react";

const MENU_ITEMS = [
  { href: "/", label: "内容纳管", icon: Files },
  { href: "/numbering", label: "编号管理", icon: Hash },
  { href: "/cli-token", label: "CLI 令牌", icon: KeyRound },
  { href: "/account", label: "我的账户", icon: UserRound },
] as const;

export function AppSidebar({ collapsed = false }: { collapsed?: boolean }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-1 flex-col gap-1 px-3 py-2">
      {MENU_ITEMS.map((item) => {
        const active = pathname === item.href;
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            title={collapsed ? item.label : undefined}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${
              active
                ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 active:bg-sidebar-accent"
            }`}
          >
            <Icon className="size-4 shrink-0" />
            <span className={collapsed ? "hidden" : ""}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
