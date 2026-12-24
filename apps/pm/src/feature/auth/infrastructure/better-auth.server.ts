/**
 * Better Auth 服务端实例(服务端 only,PM 形态)。
 *
 * 会话策略:无 Redis(内部工具),会话落 PG(session 表);注册不走
 * username 插件的邮箱注册路径——经 ./service.ts 直插 user + credential
 * account(密码经 better-auth/crypto hashPassword),/sign-up/email 禁用;
 * 登录走 /sign-in/username(account 存在 credential 记录即可)。
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { username } from "better-auth/plugins";

import { db } from "@/config/db";
import { account, session, user, verification } from "@/db/schema";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  USERNAME_MAX,
  USERNAME_MIN,
  USERNAME_RE,
} from "@/feature/auth/validation";

export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: { user, account, session, verification },
  }),
  emailAndPassword: {
    enabled: true,
    // 密码长度界限引用请求契约单一来源,禁止复写字面值
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
  },
  plugins: [
    username({
      usernameValidator: (value: string) => USERNAME_RE.test(value),
      minUsernameLength: USERNAME_MIN,
      maxUsernameLength: USERNAME_MAX,
      usernameNormalization: false,
      displayUsername: false,
      immutableUsername: true,
    }),
  ],
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email" || ctx.path === "/sign-in/email") {
        throw new APIError("FORBIDDEN", { message: "Disabled endpoint" });
      }
    }),
  },
  trustedOrigins: [process.env.BETTER_AUTH_URL ?? "http://localhost:3000"],
  advanced: {
    database: {
      validateSchema: false,
    },
  },
});
