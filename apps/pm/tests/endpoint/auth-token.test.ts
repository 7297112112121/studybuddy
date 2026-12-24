/**
 * 接口轨:CLI 令牌签发端点守卫冒烟(真依赖直调)。
 * 无会话→UNAUTHORIZED;会话内签发的覆盖语义与摘要落库由 token-service
 * 单测与验收走查承载。造号隔离,无 teardown;收尾关闭自建连接。
 */
import { afterAll, describe, expect, it } from "vitest";

import { POST as tokenPost } from "@/app/api/auth/token/route";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { jsonRequest } from "./helpers";

describe("POST /api/auth/token", () => {
  it("无会话→UNAUTHORIZED 信封", async () => {
    const response = await tokenPost(jsonRequest("/api/auth/token", "POST"));
    const body = (await response.json()) as { ok: boolean; error?: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.UNAUTHORIZED);
  });
});

afterAll(async () => {
  await db.$client.end();
});
