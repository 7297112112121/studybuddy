/**
 * 接口轨:CLI 逐文件提交端点(token 认证+写链真值)。
 * 令牌直插构造有效凭证;造号隔离;收尾关闭自建连接。
 */
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";

import { afterAll, describe, expect, it } from "vitest";

import { POST as commitPost } from "@/app/api/sync/commit/route";
import { API_ERROR } from "@/config/error";
import { db } from "@/config/db";
import { cliToken, entry, file, user } from "@/db/schema";
import { CONTENT_ERROR } from "@/feature/content/error";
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
    username: `pm_commit_${suffix}`,
  });
  const rawToken = randomBytes(24).toString("hex");
  await db.insert(cliToken).values({ userId, tokenHash: sha256(rawToken) });
  return rawToken;
}

async function commit(
  token: string,
  body: Record<string, unknown>,
): Promise<{
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  data?: { version: number };
}> {
  const response = await commitPost(
    jsonRequest("/api/sync/commit", "POST", body, {
      authorization: `Bearer ${token}`,
    }),
  );
  return (await response.json()) as never;
}

describe("POST /api/sync/commit", () => {
  it("无 Bearer→UNAUTHORIZED", async () => {
    const response = await commitPost(
      jsonRequest("/api/sync/commit", "POST", {}),
    );
    const body = (await response.json()) as { ok: boolean; error?: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.UNAUTHORIZED);
  });

  it("版本一致→提交成功且库内 file 内容更新(BR-02/EV-02)", async () => {
    const token = await seedTokenUser();
    const suffix = uniqueSuffix();
    const entryId = `e_c_${suffix}`;
    const name = `commit_ok_${suffix}`;
    await db.insert(entry).values({
      id: entryId,
      dir: "docs/root",
      name,
      type: "doc",
      status: "active",
      version: 1,
      createdBy: "u1",
      updatedBy: "u1",
    });
    await db.insert(file).values({
      id: `f_c_${suffix}`,
      entryId,
      path: "content.md",
      content: "旧",
    });

    const body = await commit(token, {
      dir: "docs/root",
      name,
      path: "content.md",
      content: "CLI 提交正文",
      version: 1,
    });
    expect(body.ok).toBe(true);
    expect(body.data?.version).toBe(2);

    const rows = await db
      .select({ content: file.content })
      .from(file)
      .where(eq(file.entryId, entryId));
    expect(rows[0]?.content).toBe("CLI 提交正文");
  });

  it("版本不一致→CONCURRENT_CONFLICT(BR-02)", async () => {
    const token = await seedTokenUser();
    const suffix = uniqueSuffix();
    await db.insert(entry).values({
      id: `e_cc_${suffix}`,
      dir: "docs/root",
      name: `commit_conflict_${suffix}`,
      type: "doc",
      status: "active",
      version: 5,
      createdBy: "u1",
      updatedBy: "u1",
    });
    const body = await commit(token, {
      dir: "docs/root",
      name: `commit_conflict_${suffix}`,
      path: "content.md",
      content: "旧版本",
      version: 4,
    });
    expect(body.ok).toBe(false);
    expect(body.error).toBe(CONTENT_ERROR.CONCURRENT_CONFLICT);
  });

  it("(dir,name) 不存在→NOT_FOUND(Boundary-3 引导管理端先建)", async () => {
    const token = await seedTokenUser();
    const body = await commit(token, {
      dir: "docs/root",
      name: `commit_missing_${uniqueSuffix()}`,
      path: "content.md",
      content: "x",
      version: 1,
    });
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.NOT_FOUND);
  });

  it("非法 dir→INVALID_INPUT 带字段错误", async () => {
    const token = await seedTokenUser();
    const body = await commit(token, {
      dir: "not-a-dir",
      name: "x",
      path: "content.md",
      content: "x",
      version: 1,
    });
    expect(body.ok).toBe(false);
    expect(body.error).toBe(API_ERROR.INVALID_INPUT);
    expect(body.fieldErrors?.dir).toBeTruthy();
  });
});

afterAll(async () => {
  await db.$client.end();
});
