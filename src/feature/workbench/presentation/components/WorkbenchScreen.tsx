"use client";

/**
 * /workbench 承接客户端屏（工作台正式设计未做，整屏为占位承接，正式设计
 * 落地时整块替换）——会话经 authClient 会话 store 订阅取展示数据；未登录
 * 时 (app) 布局守卫先行承接，本屏不重复判会话。
 *
 * 退出登录与日历入口已由全局应用壳承接（导航栏右端退出 + 「日程安排」段位），
 * 本屏只剩承接内容；页面供高改由壳的内容区承接，不再自起满屏。
 */
import { useStore } from "better-auth/react";

import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

export default function WorkbenchScreen() {
  const { data: session } = useStore(authClient.useSession);

  if (!session) {
    return null;
  }

  return (
    <main className="flex min-h-full flex-1 flex-col items-center justify-center gap-6 bg-muted p-4">
      <h1 className="text-2xl font-bold text-foreground">工作台</h1>
      <p className="text-sm text-muted-foreground">
        当前登录：
        <span data-testid="session-account">{session.user.username}</span>
      </p>
    </main>
  );
}
