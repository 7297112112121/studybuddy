/**
 * Better Auth 全部认证端点挂载:含 /sign-in/username、/sign-out 等;
 * /sign-up/email 与 /sign-in/email 被 better-auth.server 的 before-hook
 * 以 403 拦死(无邮箱凭据形态)。方法集合由 toNextJsHandler 全量导出,
 * 未命名捕获段 [...all] 承接 Better Auth 的全部端点路径。
 */
import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/feature/auth/infrastructure/better-auth.server";

export const { GET, POST, PATCH, PUT, DELETE } = toNextJsHandler(auth.handler);
