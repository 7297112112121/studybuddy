/**
 * 认证域用例(D-01):注册(BR-04 账号总数 ≤3)与会话读取。
 * 注册在单事务内直插 user + credential account(密码经 better-auth/crypto
 * hashPassword,与核心同参数 scrypt,永不存明文);登录由 better-auth
 * /sign-in/username 端点承载(挂载于 /api/auth/[...all])。
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { hashPassword } from "better-auth/crypto";

import { db } from "@/config/db";
import { account, auditLog, cliToken, user } from "@/db/schema";
import { auth } from "@/feature/auth/infrastructure/better-auth.server";
import { ApiError } from "@/config/error";
import { AUTH_ERROR, PG_UNIQUE_VIOLATION } from "@/feature/auth/error";

/** 注册:BR-04 账号上限校验 → 建 user + credential account */
export async function registerAccount(input: {
  username: string;
  password: string;
}): Promise<{ id: string; username: string }> {
  const rows = await db.select({ total: user.id }).from(user);
  if (rows.length >= 3) {
    throw new ApiError(AUTH_ERROR.ACCOUNT_LIMIT);
  }
  const userId = randomUUID();
  try {
    await db.insert(user).values({
      id: userId,
      name: input.username,
      username: input.username,
    });
    await db.insert(account).values({
      id: randomUUID(),
      userId,
      providerId: "credential",
      accountId: userId,
      password: await hashPassword(input.password),
    });
  } catch (error) {
    // drizzle 将驱动错误包装在 cause 链上:顶层与 cause 均查 PG 唯一冲突码
    // (ITEM-3 执行记录:接口轨真库首验暴露,顶层判定漏读包装层)
    const pgCode = (
      error as { code?: string; cause?: { code?: string } } | undefined
    )?.code;
    const causeCode = (error as { cause?: { code?: string } } | undefined)
      ?.cause?.code;
    if (pgCode === PG_UNIQUE_VIOLATION || causeCode === PG_UNIQUE_VIOLATION) {
      throw new ApiError("INVALID_INPUT", {
        username: "auth.error.usernameTaken",
      });
    }
    throw error;
  }
  return { id: userId, username: input.username };
}

export type PmAuthSession = {
  user: { id: string; username: string };
};

/**
 * 会话查询:无有效会话返回 null;查询异常向上抛,由契约切面归一。
 * headers 来源优先取调用方 request(接口轨直调无 next/headers request
 * scope,ITEM-3 执行记录);无 request 时回退 next/headers(页面侧调用)。
 */
export async function getCurrentSession(
  request?: Request,
): Promise<PmAuthSession | null> {
  const raw = await auth.api.getSession({
    headers: request?.headers ?? (await headers()),
  });
  if (!raw) {
    return null;
  }
  return {
    user: {
      id: raw.user.id,
      username: raw.user.username ?? "",
    },
  };
}

/** 审计动作词汇(EV-01) */
const AUDIT_TOKEN_ISSUED = "token.issue";

/**
 * CLI 令牌签发(ITEM-3,D-03/C-02):生成 ≥32 字符随机令牌(双段 base64url,
 * B-03 建议随批准生效),SHA-256 摘要落 cli_token(一用户一行,生成即覆盖
 * 旧值,D-06);明文仅在本次响应返回,服务端不存明文,审计记 token.issue
 * (EV-01,不记明文/摘要)。
 */
export async function issueToken(userId: string): Promise<{ token: string }> {
  const token = `${randomBytes(24).toString("base64url")}${randomBytes(24).toString("base64url")}`;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await db
    .insert(cliToken)
    .values({ userId, tokenHash })
    .onConflictDoUpdate({
      target: cliToken.userId,
      set: { tokenHash, createdAt: new Date() },
    });
  await db.insert(auditLog).values({
    id: randomUUID(),
    actor: userId,
    action: AUDIT_TOKEN_ISSUED,
    target: userId,
    createdAt: new Date(),
  });
  return { token };
}

/** CLI 令牌校验(BR-05):摘要比对命中返回 userId,否则 null(切面归一 UNAUTHORIZED)。 */
export async function verifyToken(rawToken: string): Promise<string | null> {
  const tokenHash = createHash("sha256").update(rawToken).digest("hex");
  const rows = await db
    .select({ userId: cliToken.userId })
    .from(cliToken)
    .where(eq(cliToken.tokenHash, tokenHash));
  return rows[0]?.userId ?? null;
}
