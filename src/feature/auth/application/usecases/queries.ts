/**
 * 认证技术层读路径
 */
import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";

import { db } from "@/common/db";
import { USER_ROLE, ADMIN_ROLE } from "@/feature/auth/validation";
import { user } from "@/db/schema";

import { auth } from "../../infrastructure/better-auth.server";

export type AuthSession = {
  user: { id: string; name: string; username: string; role: string };
  session: { id: string; userId: string; expiresAt: Date };
};

/** Better Auth getSession 原始载荷类型(toAuthSession 入参与单测构造共用)。 */
type RawSession = Awaited<ReturnType<typeof auth.api.getSession>>;

/**
 * 纯映射:原始载荷 → AuthSession 的字段拣选与归一,null 透传。
 * username 可空归一空串(Better Auth 类型标可空,注册路径恒有值);
 * role 可空归一默认角色(库列非空带默认,类型面标可空);expiresAt
 * 归一 Date 实例。
 */
export function toAuthSession(raw: RawSession): AuthSession | null {
  if (!raw) {
    return null;
  }
  return {
    user: {
      id: raw.user.id,
      name: raw.user.name,
      username: raw.user.username ?? "",
      role: raw.user.role ?? USER_ROLE,
    },
    session: {
      id: raw.session.id,
      userId: raw.session.userId,
      expiresAt: new Date(raw.session.expiresAt),
    },
  };
}

/** 未登录返回 null;查询异常向上抛;本函数不记录任何请求 */
export async function getCurrentSession(): Promise<AuthSession | null> {
  const headersList = await headers();
  return toAuthSession(await auth.api.getSession({ headers: headersList }));
}

/** 列管理员用户 id(未封禁):平台 agent 属主解析读路径;查询异常向上抛。 */
export async function listAdminUserIds(): Promise<string[]> {
  const rows = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.role, ADMIN_ROLE), eq(user.banned, false)));
  return rows.map((row) => row.id);
}
