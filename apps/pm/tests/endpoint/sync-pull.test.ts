/**
 * 接口轨:CLI 全量拉取端点(token 认证+全量投影真值)。
 * 令牌直插 cli_token 行构造有效凭证(明文测试自造);造号隔离;
 * 收尾关闭自建连接。
 */
import { createHash, randomBytes } from "node:crypto";

import { afterAll, describe, expect, it } from "vitest";

import { GET as pullGet } from "@/app/api/sync/pull/route";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { cliToken, entry, file, user } from "@/db/schema";
import { jsonRequest, uniqueSuffix } from "./helpers";

function sha256(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

async function seedTokenUser(): Promise<string> {
  const suffix = uniqueSuffix();
  const userId = `u_${suffix}`;
  await db.insert(user).values({
    id: userId,
    name: suffix,
    username: `pm_pull_${suffix}`,
  });
  const rawToken = randomBytes(24).toString("hex");
  await db.insert(cliToken).values({ userId, tokenHash: sha256(rawToken) });
  return rawToken;
}

async function bearerGet(path: string, token?: string): Promise<Response> {
  return pullGet(
    jsonRequest(
      path,
      "GET",
      undefined,
      token ? { authorization: `Bearer ${token}` } : {},
    ),
  );
}

describe("GET /api/sync/pull", () => {
  it("无 Bearer→UNAUTHORIZED", async () => {
    const body = (await (await bearerGet("/api/sync/pull")).json()) as {
      ok: boolean;
      error?: string;
    };
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.UNAUTHORIZED);
  });

  it("无效令牌→UNAUTHORIZED(BR-05)", async () => {
    const body = (await (await bearerGet("/api/sync/pull", "bad")).json()) as {
      ok: boolean;
      error?: string;
    };
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.UNAUTHORIZED);
  });

  it("有效令牌→全量投影:active 出现且带 files,deleted 不出现(BR-04)", async () => {
    const token = await seedTokenUser();
    const suffix = uniqueSuffix();
    const activeId = `e_act_${suffix}`;
    const deletedId = `e_del_${suffix}`;
    await db.insert(entry).values([
      {
        id: activeId,
        dir: "docs",
        name: `pull_active_${suffix}`,
        type: "doc",
        status: "active",
        version: 2,
        createdBy: "u1",
        updatedBy: "u1",
      },
      {
        id: deletedId,
        dir: "docs",
        name: `pull_deleted_${suffix}`,
        type: "doc",
        status: "deleted",
        version: 1,
        createdBy: "u1",
        updatedBy: "u1",
      },
    ]);
    await db.insert(file).values({
      id: `f_${suffix}`,
      entryId: activeId,
      path: "content.md",
      content: "投影正文",
    });

    const response = await bearerGet("/api/sync/pull", token);
    const body = (await response.json()) as {
      ok: boolean;
      data?: {
        entries: {
          dir: string;
          name: string;
          version: number;
          files: { path: string; content: string }[];
        }[];
      };
    };
    expect(body.ok).toBe(true);
    const names = body.data?.entries.map((e) => e.name) ?? [];
    expect(names).toContain(`pull_active_${suffix}`);
    expect(names).not.toContain(`pull_deleted_${suffix}`);
    const target = body.data?.entries.find(
      (e) => e.name === `pull_active_${suffix}`,
    );
    expect(target?.version).toBe(2);
    expect(target?.files).toEqual([
      { path: "content.md", content: "投影正文" },
    ]);
  });
});

afterAll(async () => {
  await db.$client.end();
});
