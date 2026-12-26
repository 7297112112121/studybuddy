/**
 * 根管理员引导单测(FIX-22):不存在即建 user + credential account,
 * 已存在按 env 重置 credential 密码,env 不合法阻断。
 * mock 边界:被测层 ensureRootAdmin 的相邻依赖是 db 模块(单测纪律),
 * db 以桩链供数;hashPassword 为纯计算不桩。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const dbStub = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: dbStub,
}));

import { ensureRootAdmin } from "@/feature/auth/infrastructure/root-admin";

describe("根管理员注入", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
    dbStub.insert.mockReset();
    dbStub.update.mockReset();
    vi.unstubAllEnvs();
  });

  it("账户不存在:建 user 与 credential account(密码经 hashPassword)", async () => {
    dbStub.select.mockReturnValue({
      from: vi.fn(() => ({ where: vi.fn(async () => []) })),
    });
    const valuesCalls: Record<string, unknown>[] = [];
    dbStub.insert.mockReturnValue({
      values: vi.fn(async (values: Record<string, unknown>) => {
        valuesCalls.push(values);
        return undefined;
      }),
    });
    await ensureRootAdmin();
    const created = valuesCalls.find((values) => values.username === "admin");
    expect(created).toBeDefined();
    const credential = valuesCalls.find(
      (values) => values.providerId === "credential",
    );
    expect(credential?.userId).toBe(created?.id);
    expect(credential?.accountId).toBe(created?.id);
    expect(credential?.password).not.toBe("123456asd");
  });

  it("账户已存在:按 env 重置 credential 密码,不重复建账户", async () => {
    vi.stubEnv("PM_ROOT_USERNAME", "admin");
    vi.stubEnv("PM_ROOT_PASSWORD", "new-password-9");
    dbStub.select.mockReturnValue({
      from: vi.fn(() => ({ where: vi.fn(async () => [{ id: "u1" }]) })),
    });
    const setCalls: Record<string, unknown>[] = [];
    dbStub.update.mockReturnValue({
      set: vi.fn((values: Record<string, unknown>) => {
        setCalls.push(values);
        return { where: vi.fn(async () => undefined) };
      }),
    });
    await ensureRootAdmin();
    expect(setCalls).toHaveLength(1);
    expect(setCalls[0]?.password).not.toBe("new-password-9");
    expect(dbStub.insert).not.toHaveBeenCalled();
  });

  it("env 不合法:阻断注入并抛错", async () => {
    vi.stubEnv("PM_ROOT_USERNAME", "ab");
    await expect(ensureRootAdmin()).rejects.toThrow("根管理员环境变量不合法");
  });
});
