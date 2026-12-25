"use client";

/**
 * (app) 侧栏菜单(UI-5):菜单项渲染与活跃判定;无 i18n(D-12),文案直书。
 */
import Link from "next/link";
import { usePathname } from "next/navigation";

const MENU_ITEMS = [
  { href: "/", label: "内容纳管" },
  { href: "/numbering", label: "编号管理" },
  { href: "/cli-token", label: "CLI 令牌" },
] as const;

export function AppSidebar() {
  const pathname = usePathname();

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
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
