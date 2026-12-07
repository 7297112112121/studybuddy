/**
 * 根管理员引导(适配点):环境变量(根管理员环境变量
 * ROOT_ADMIN_USERNAME/ROOT_ADMIN_PASSWORD)配置即启用——注册账户并确保
 * 管理员角色,幂等可重复执行;未配置则跳过,服务启动引导(instrumentation)
 * 一次性调用。
 */
import { eq } from "drizzle-orm";
import { z } from "zod";

import { ApiError } from "@/common/error";
import { db } from "@/common/db";
import { logger } from "@/common/logger";
import { user } from "@/db/schema";
import { ADMIN_ROLE } from "@/validation/admin";
import { PASSWORD_RE, USERNAME_RE } from "@/validation/auth";

import { USERNAME_ALREADY_REGISTERED } from "./error";
import { registerWithUsername } from "./service";

/** 根管理员环境变量校验:账户名/密码规则与注册同源引用,勿复写字面值。 */
const rootAdminEnvSchema = z.object({
  username: z.string().regex(USERNAME_RE),
  password: z.string().regex(PASSWORD_RE),
});

/** 根管理员引导:未配置跳过;配置不合法抛错阻断启动;已存在账户仅确保角色。 */
export async function bootstrapRootAdmin(): Promise<void> {
  const username = process.env.ROOT_ADMIN_USERNAME;
  const password = process.env.ROOT_ADMIN_PASSWORD;
  if (!username || !password) {
    logger.warn(
      "根管理员环境变量未配置(ROOT_ADMIN_USERNAME/ROOT_ADMIN_PASSWORD),跳过根管理员引导",
    );
    return;
  }
  const parsed = rootAdminEnvSchema.safeParse({ username, password });
  if (!parsed.success) {
    throw new Error(
      "根管理员环境变量不合法(ROOT_ADMIN_USERNAME/ROOT_ADMIN_PASSWORD 不满足账户名/密码规则)",
    );
  }
  try {
    await registerWithUsername({ username, password });
    logger.info({ username }, "根管理员账户已创建");
  } catch (err) {
    if (!(
      err instanceof ApiError && err.code === USERNAME_ALREADY_REGISTERED
    )) {
      throw err;
    }
    logger.info({ username }, "根管理员账户已存在,跳过注册");
  }
  await db
    .update(user)
    .set({ role: ADMIN_ROLE })
    .where(eq(user.username, username));
  logger.info({ username }, "根管理员角色已确保");
}
