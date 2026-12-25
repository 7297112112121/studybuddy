/**
 * (app) 布局组(UI-5→ITEM-5):服务端权威守卫——未登录统一送登录页
 * (对齐 apps/web 管理端守卫先例,替换客户端 fetch 探测,免闪屏);布局
 * 为左侧栏(标识+菜单,含「我的账户」子页入口)+内容区,顶栏已删除
 * (身份与退出迁入「我的账户」子页)。
 */
import { redirect } from "next/navigation";

import { AppSidebarShell } from "@/components/layout/AppSidebarShell";
import { getCurrentSession } from "@/feature/auth";

// 守卫会话判定语义为阻塞:登录态未判前不流式出内容(cacheComponents
// 预渲染豁免,与 web 管理端布局同形)。
export const instant = false;

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return (
    <div className="flex h-dvh">
      <AppSidebarShell />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
