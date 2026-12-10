/**
 * 管理端守卫布局(admin-console-layout 布局壳落地):服务端权威判定
 * ——未登录或非管理员统一送管理端登录页(非管理员在登录页登录后被拒
 * 并提示),proxy 快速门只做首跳分流;布局为经典管理后台:左侧栏(标识
 * +菜单)+ 顶栏(身份/退出)+ 内容区。
 */
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/feature/auth";
import { ROUTES } from "@/common/routes";
import AdminSidebar from "@/feature/admin/presentation/components/AdminSidebar";
import AdminTopbar from "@/feature/admin/presentation/components/AdminTopbar";
import { ADMIN_ROLE } from "@/feature/auth/validation";

// 守卫会话判定语义为阻塞:管理员身份未判前不流式出内容(cacheComponents
// 预渲染豁免,与日历页先例同形)。
export const instant = false;

export default async function AdminConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const t = await getTranslations("admin");
  const session = await getCurrentSession();
  if (!session || session.user.role !== ADMIN_ROLE) {
    redirect(ROUTES.adminLogin);
  }
  return (
    <div className="flex h-dvh">
      <aside className="flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="flex h-16 shrink-0 items-center px-4 text-sm font-semibold tracking-wide">
          {t("brand")}
        </div>
        <AdminSidebar />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar username={session.user.name} />
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
