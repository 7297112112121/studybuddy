/**
 * 根管理员引导(适配点):环境变量(PM_ROOT_USERNAME/PM_ROOT_PASSWORD)注入
 * 根管理员账户,未配置启用内置默认;幂等可重复执行——已存在账户以 env 密码
 * 重置 credential(以 env 为准),服务启动引导(instrumentation)一次性调用。
 * 密码经 better-auth/crypto hashPassword(与核心同参数 scrypt,永不存明文)。
 */
import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";

import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { account, user } from "@/db/schema";
import {
  ROOT_ADMIN_PASSWORD_DEFAULT,
  ROOT_ADMIN_USERNAME_DEFAULT,
  rootAdminEnvSchema,
} from "@/feature/auth/validation";

/** 根管理员注入:不存在即建 user + credential account;存在则按 env 重置密码。 */
export async function ensureRootAdmin(): Promise<void> {
  const username = process.env.PM_ROOT_USERNAME ?? ROOT_ADMIN_USERNAME_DEFAULT;
  const password = process.env.PM_ROOT_PASSWORD ?? ROOT_ADMIN_PASSWORD_DEFAULT;
  const parsed = rootAdminEnvSchema.safeParse({ username, password });
  if (!parsed.success) {
    throw new Error(
      "根管理员环境变量不合法(PM_ROOT_USERNAME/PM_ROOT_PASSWORD 不满足账户名/密码规则)",
    );
  }
  const passwordHash = await hashPassword(password);
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, username));
  const existing = rows[0];
  if (existing) {
    await db
      .update(account)
      .set({ password: passwordHash, updatedAt: new Date() })
      .where(
        and(
          eq(account.userId, existing.id),
          eq(account.providerId, "credential"),
        ),
      );
    logger.info({ username }, "根管理员密码已按环境变量重置");
    return;
  }
  const userId = randomUUID();
  await db.insert(user).values({ id: userId, name: username, username });
  await db.insert(account).values({
    id: randomUUID(),
    userId,
    providerId: "credential",
    accountId: userId,
    password: passwordHash,
  });
  logger.info({ username }, "根管理员账户已创建");
}
