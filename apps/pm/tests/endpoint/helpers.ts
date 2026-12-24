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
