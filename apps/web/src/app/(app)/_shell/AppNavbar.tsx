"use client";

/**
 * 全局导航栏（全局应用壳顶部段位）：左端产品标识占位，中段段位导航
 * （当前段高亮），右端退出登录。「未来扩展功能」段尚无对应页面，先不渲染。
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import AuthSignOutButton from "@/feature/auth/presentation/components/AuthSignOutButton";
import { ROUTES } from "@/config/routes";

/** 段位词汇：段名 → 落点路由，当前段由 pathname 判定。 */
const NAV_ITEMS = [
  { href: ROUTES.workbench, labelKey: "workbench" },
  { href: ROUTES.calendar, labelKey: "schedule" },
  { href: ROUTES.bank, labelKey: "bank" },
  { href: ROUTES.classroom, labelKey: "classroom" },
] as const;

export default function AppNavbar() {
  const pathname = usePathname();
  const t = useTranslations("shell.nav");

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-6 border-b border-border px-4 md:px-6">
      <span
        className="text-base font-bold text-foreground"
        data-testid="app-brand"
      >
        StudyBuddy
      </span>
      <nav aria-label={t("label")} className="flex items-center gap-1">
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              data-testid={`nav-${item.labelKey}`}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              {t(item.labelKey)}
            </Link>
          );
        })}
      </nav>
      <AuthSignOutButton />
    </header>
  );
}
