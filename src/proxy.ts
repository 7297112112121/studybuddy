/**
 * /admin 首跳快速门:仅判会话 cookie 存在性做快速重定向(管理端登录页
 * 自身放行),权威判定在 admin 布局守卫与管理员契约变体。Next 16 起
 * middleware 约定更名为 proxy。
 */
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { ROUTES } from "@/common/routes";

export function proxy(request: NextRequest) {
  if (
    !getSessionCookie(request) &&
    !request.nextUrl.pathname.startsWith(ROUTES.adminLogin)
  ) {
    return NextResponse.redirect(new URL(ROUTES.adminLogin, request.url));
  }
}

export const config = { matcher: ["/admin/:path*"] };
