/**
 * /admin 首跳快速门:仅判会话 cookie 存在性做快速重定向,权威判定
 * 在 admin 布局守卫与管理员契约变体。Next 16 起 middleware 约定更名
 * 为 proxy。
 */
import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { ROUTES } from "@/common/routes";

export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    return NextResponse.redirect(new URL(ROUTES.login, request.url));
  }
}

export const config = { matcher: ["/admin/:path*"] };
