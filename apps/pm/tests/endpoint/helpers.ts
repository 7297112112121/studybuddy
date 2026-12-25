/**
 * 接口轨直调基座(单一实现,禁文件内私有复制):JSON 请求构造与
 * 唯一造号。CSRF origin 语义仅 better-auth 自有端点需要,PM 自有
 * 端点(register/entries/exports)无 origin 校验。
 */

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

/**
 * 会话登录基座:自注册唯一账户(已存在/达上限容忍)后经
 * /sign-in/username 登录,汇出 cookie 头(跨用例复用)。
 * 依赖调用侧已桩 next/headers 并注册 auth 路由(authed 直调基座见各测试文件)。
 */
export async function signInCookie(account: {
  username: string;
  password: string;
}): Promise<string> {
  const { POST: authPost } = await import("@/app/api/auth/[...all]/route");
  const { POST: registerPost } = await import("@/app/api/auth/register/route");
  const origin = { origin: "http://localhost:3000" };
  await registerPost(
    jsonRequest("/api/auth/register", "POST", {
      username: account.username,
      password: account.password,
    }),
  ).catch(() => undefined);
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
