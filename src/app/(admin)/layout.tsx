/**
 * admin 路由组守卫布局:服务端权威判定——未登录去登录页,已登录非
 * 管理员回主应用(首页已有登录态分流);proxy 快速门只做首跳分流。
 */
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/auth";
import { ROUTES } from "@/common/routes";
import { ADMIN_ROLE } from "@/validation/admin";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getCurrentSession();
  if (!session) {
    redirect(ROUTES.login);
  }
  if (session.user.role !== ADMIN_ROLE) {
    redirect("/");
  }
  return children;
}
