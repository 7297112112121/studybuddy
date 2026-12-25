/**
 * 我的账户子页(ITEM-5 追加):账户信息与退出登录入口;身份由服务端
 * 会话注入(与守卫同源,不自取)。
 */
import { redirect } from "next/navigation";

import { getCurrentSession } from "@/feature/auth";
import { AccountPanel } from "@/feature/auth/presentation/components/AccountPanel";

// 会话读取阻塞语义,与 (app) 守卫布局同形(cacheComponents)。
export const instant = false;

export default async function AccountPage() {
  const session = await getCurrentSession();
  if (!session) {
    redirect("/login");
  }
  return <AccountPanel username={session.user.username} />;
}
