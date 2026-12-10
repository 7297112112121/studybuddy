/**
 * 管理端登录页(/admin/login):守卫布局之外(未登录可达);管理员已
 * 登录直进 /admin,非管理员已登录呈现拒绝提示;登录卡为管理端视觉语汇,
 * 不套控制台布局壳。
 */
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/feature/auth";
import { ROUTES } from "@/common/routes";
import AdminLoginForm from "@/feature/admin/presentation/components/AdminLoginForm";
import { ADMIN_ROLE } from "@/feature/auth/validation";

// 登录页按会话态分流(管理员直进/非管理员拒绝提示),会话判定阻塞语义。
export const instant = false;

export default async function AdminLoginPage() {
  const t = await getTranslations("admin");
  const session = await getCurrentSession();
  if (session?.user.role === ADMIN_ROLE) {
    redirect(ROUTES.admin);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-xl border border-border bg-card p-6">
        <div className="mb-6 flex flex-col gap-1">
          <span className="text-sm font-semibold tracking-wide">
            {t("brand")}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("login.title")}
          </span>
        </div>
        <AdminLoginForm forbidden={session != null} />
      </div>
    </main>
  );
}
