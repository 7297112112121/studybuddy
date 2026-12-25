"use client";

/**
 * 管理端顶栏(admin-console-layout 顶栏):管理员身份展示与退出入口;
 * 会话身份由守卫布局注入,不自取。
 */
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

import { ROUTES } from "@/config/routes";
import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

type AdminTopbarProps = {
  username: string;
};

export default function AdminTopbar({ username }: AdminTopbarProps) {
  const t = useTranslations("admin");
  const router = useRouter();

  // 退出统一送管理端登录页(管理端会话语境);真 reject 吞掉,finally
  // 强制跳转(与主应用 AuthSignOutButton 同形)。
  const handleSignOut = () => {
    void authClient
      .signOut()
      .catch(() => {})
      .finally(() => {
        router.replace(ROUTES.adminLogin);
      });
  };

  return (
    <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4">
      <span />
      <div className="flex items-center gap-3">
        <span className="text-sm text-muted-foreground">{username}</span>
        <button
          type="button"
          onClick={handleSignOut}
          className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-muted active:bg-accent"
        >
          {t("topbar.signOut")}
        </button>
      </div>
    </div>
  );
}
