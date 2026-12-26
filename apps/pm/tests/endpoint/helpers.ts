export async function seedAccount(account: {
  username: string;
  password: string;
}): Promise<void> {
  const { eq } = await import("drizzle-orm");
  const { hashPassword } = await import("better-auth/crypto");
  const { randomUUID } = await import("node:crypto");
  const { db } = await import("@/config/db");
  const { user, account: accountTable } = await import("@/db/schema");
  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.username, account.username));
  if (existing.length > 0) {
    return;
  }
  const userId = randomUUID();
  await db
    .insert(user)
    .values({ id: userId, name: account.username, username: account.username });
  await db.insert(accountTable).values({
    id: randomUUID(),
    userId,
    providerId: "credential",
    accountId: userId,
    password: await hashPassword(account.password),
  });
}

/** 端点直调 JSON 请求构造:origin 拼接留本基座,路径由调用方传词汇。 */
export function jsonRequest(
  path: string,
  method: string,
  body?: unknown,
  headers?: Record<string, string>,
): Request {
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** 跨运行唯一造号(隔离靠唯一造号替代 teardown)。 */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** 编号类型前缀唯一造号:BR-03 限定大写字母 2-10,取 6 随机大写字母。 */
export function uniqueTypeKey(): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let key = "";
  for (let i = 0; i < 6; i += 1) {
    key += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return key;
}

export async function signInCookie(account: {
  username: string;
  password: string;
}): Promise<string> {
  const { POST: authPost } = await import("@/app/api/auth/[...all]/route");
  const origin = { origin: "http://localhost:3000" };
  await seedAccount(account);
  const response = await authPost(
    jsonRequest(
      "/api/auth/sign-in/username",
      "POST",
      {
        username: account.username,
        password: account.password,
      },
      origin,
    ),
  );
  const cookies = response.headers.getSetCookie();
  if (cookies.length === 0) {
    throw new Error(
      `登录失败:未取得会话 cookie status=${response.status} body=${await response.text()}`,
    );
  }
  return cookies.map((c) => c.split(";")[0]).join("; ");
}

/** 会话直调基座:注入 headers 桩 cookie 并构造带 cookie 请求。 */
export function authedRequest(
  headersState: { value: Headers },
  cookie: string,
  path: string,
  method: string,
  body?: unknown,
): Request {
  headersState.value = new Headers({ cookie });
  return jsonRequest(path, method, body, { cookie });
}
