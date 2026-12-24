/**
 * better-auth.client 单元测试（Better Auth 客户端 SDK 装配契约，client-safe）。
 *
 * 此处闭合 design 开放问题 #2：`authClient.signIn.username` 方法名
 * 是否为 usernameClient 实际生成的 SDK 方法（契约锚点是端点
 * POST /sign-in/username，客户端方法仅是语法糖）。运行时断言其为
 * function，即证明方法名与 design 契约一致。
 */
import { describe, expect, it } from "vitest";

import { authClient } from "@/feature/auth/infrastructure/better-auth.client";

describe("authClient（src/config/better-auth.client.ts）", () => {
  it("暴露 signIn.username 方法（开放问题 #2 运行时闭合）", () => {
    expect(typeof authClient.signIn.username).toBe("function");
  });

  it("暴露 signOut 方法", () => {
    expect(typeof authClient.signOut).toBe("function");
  });
});
