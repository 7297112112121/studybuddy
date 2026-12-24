/**
 * 接口轨:注册端点与内容端点会话守卫冒烟(真依赖直调+落库真值)。
 * 造号隔离,无 teardown;收尾关闭自建连接。
 */
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";

import { db } from "@/config/db";
import { user } from "@/db/schema";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { GET as entriesGet } from "@/app/api/entries/route";
import { jsonRequest, uniqueSuffix } from "./helpers";

describe("POST /api/auth/register", () => {
  it("注册成功:信封 ok 且库内 user 行可裸读", async () => {
    const username = `pm_reg_${uniqueSuffix()}`;
    const response = await registerPost(
      jsonRequest("/api/auth/register", "POST", {
        username,
        password: "12345678",
      }),
    );
    const body = (await response.json()) as {
      ok: boolean;
      data?: { username: string };
    };
    expect(body.ok).toBe(true);
    expect(body.data?.username).toBe(username);

    const rows = await db
      .select({ username: user.username })
      .from(user)
      .where(eq(user.username, username));
    expect(rows).toHaveLength(1);
  });

  it("重复账户名注册:归一输入无效带字段错误,原数据未动", async () => {
    const username = `pm_dup_${uniqueSuffix()}`;
    await registerPost(
      jsonRequest("/api/auth/register", "POST", {
        username,
        password: "12345678",
      }),
    );
    const response = await registerPost(
      jsonRequest("/api/auth/register", "POST", {
        username,
        password: "87654321",
      }),
    );
    const body = (await response.json()) as {
      ok: boolean;
      error?: string;
      fieldErrors?: Record<string, string>;
    };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("INVALID_INPUT");
    expect(body.fieldErrors?.username).toBeTruthy();

    const rows = await db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.username, username));
    expect(rows).toHaveLength(1);
  });
});

describe("GET /api/entries 会话守卫", () => {
  it("无会话读列表:归一未授权", async () => {
    const response = await entriesGet(jsonRequest("/api/entries", "GET"));
    const body = (await response.json()) as {
      ok: boolean;
      error?: string;
    };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("UNAUTHORIZED");
  });
});

afterAll(async () => {
  await db.$client.end();
});
