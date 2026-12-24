/**
 * 认证域单测(S-07):BR-04 上限与唯一冲突折算。
 * mock 边界:被测层 registerAccount 的相邻依赖是 db 模块(单测纪律),
 * db 以桩链供数;better-auth.server 经 barrel 触达,凭 config env 注入的
 * 测试 secret 构造(不触库)。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbStub = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: dbStub,
}));

import { registerAccount } from "@/feature/auth";

/** 桩链:select({total}).from(user) 返回给定行集 */
function stubSelectRows(rows: { total: string }[]): void {
  dbStub.select.mockReturnValue({
    from: vi.fn(async () => rows),
  });
}

describe("认证域写用例", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
    dbStub.insert.mockReset();
  });

  it("S-07 账号总数达上限(≥3)后注册拒绝并归一上限码(BR-04)", async () => {
    stubSelectRows([{ total: "u1" }, { total: "u2" }, { total: "u3" }]);
    await expect(
      registerAccount({ username: "u4", password: "12345678" }),
    ).rejects.toMatchObject({ code: "ACCOUNT_LIMIT" });
  });

  it("S-07b 账户名唯一冲突(23505)折算为输入无效带字段错误", async () => {
    stubSelectRows([]);
    dbStub.insert.mockReturnValue({
      values: vi.fn(async () => {
        throw Object.assign(new Error("duplicate key"), { code: "23505" });
      }),
    });
    await expect(
      registerAccount({ username: "taken", password: "12345678" }),
    ).rejects.toMatchObject({
      code: "INVALID_INPUT",
      fieldErrors: { username: expect.any(String) },
    });
  });

  it("S-07c credential account 以 userId 关联(better-auth 凭据校验键,回归 D-ACC-1)", async () => {
    stubSelectRows([]);
    const valuesCalls: Record<string, unknown>[] = [];
    dbStub.insert.mockReturnValue({
      values: vi.fn(async (values: Record<string, unknown>) => {
        valuesCalls.push(values);
        return undefined;
      }),
    });
    const created = await registerAccount({
      username: "acc1",
      password: "12345678",
    });
    const credential = valuesCalls.find(
      (values) => values.providerId === "credential",
    );
    expect(credential).toBeDefined();
    expect(credential?.accountId).toBe(created.id);
  });
});
