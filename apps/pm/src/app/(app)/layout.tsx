/**
 * (app) 布局组(UI-5):服务端权威守卫——未登录统一送登录页(对齐
 * apps/web 管理端守卫先例,替换客户端 fetch 探测,免闪屏);布局为经典
 * 管理后台:左侧栏(标识+菜单)+顶栏(身份/退出)+内容区。
 */
import { redirect } from "next/navigation";

import { AppSidebar } from "@/components/layout/AppSidebar";
import { AppTopbar } from "@/components/layout/AppTopbar";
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
      <aside className="flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="flex h-16 shrink-0 items-center px-4 text-sm font-semibold tracking-wide">
          项目管理
        </div>
        <AppSidebar />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar username={session.user.username} />
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
