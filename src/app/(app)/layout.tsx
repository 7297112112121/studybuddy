/**
 * (app) 路由组布局：挂已认证之门 + 全局应用壳——顶部导航栏与 AI 功能
 * 侧栏全局常驻，子页渲染进壳的内容区。安全边界在统一接口逐端点会话
 * 校验（守卫客户端化的配套硬约束），本布局门只做路由级分流。
 */
import { AuthenticatedGate } from "@/app/_guards/SessionGate";
import { ROUTES } from "@/common/routes";

import AiRail from "./_shell/AiRail";
import AppNavbar from "./_shell/AppNavbar";

export default function AppLayout(props: LayoutProps<"/">) {
  return (
    <AuthenticatedGate fallbackTo={ROUTES.login}>
      <div className="flex min-h-screen text-foreground">
        <div className="flex min-w-0 flex-1 flex-col">
          <AppNavbar />
          <div className="flex min-w-0 flex-1 flex-col">{props.children}</div>
        </div>
        <AiRail />
      </div>
    </AuthenticatedGate>
  );
}
