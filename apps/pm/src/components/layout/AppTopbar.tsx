"use client";

/**
 * (app) 顶栏(UI-5):登录身份展示与退出入口;身份由守卫布局注入,不自取。
 * 退出吞掉 reject 强制跳登录页(与 apps/web AdminTopbar 同形)。
 */
import { useRouter } from "next/navigation";

import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

type AppTopbarProps = {
  username: string;
};

export function AppTopbar({ username }: AppTopbarProps) {
  const router = useRouter();

  const handleSignOut = () => {
    void authClient
      .signOut()
      .catch(() => {})
      .finally(() => {
        router.replace("/login");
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
          退出
        </button>
      </div>
    </div>
  );
}
