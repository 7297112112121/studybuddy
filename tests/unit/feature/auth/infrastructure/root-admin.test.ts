/**
 * 根管理员引导单测(src/auth/root-admin.ts):环境变量门控(未配置跳过、
 * 不合法拒启)、注册冲突幂等、其余异常上抛。注册与 DB 经 vi.mock 桩接
 * (相邻下一层,先例同 auth service 单测);真依赖引导链路归 E2E 轨。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { user } from "@/db/schema";
import { ApiError } from "@/config/error";
import { ADMIN_ROLE } from "@/feature/auth/validation";
import { USERNAME_ALREADY_REGISTERED } from "@/feature/auth/error";
import { bootstrapRootAdmin } from "@/feature/auth/infrastructure/root-admin";
import { registerWithUsername } from "@/feature/auth/application/usecases/service";

vi.mock("@/feature/auth/application/usecases/service", () => ({
  registerWithUsername: vi.fn(),
}));
vi.mock("@/config/db", () => ({
  db: { update: vi.fn() },
}));
vi.mock("@/config/logger", () => ({
  logger: { warn: vi.fn(), info: vi.fn() },
}));

const registerMock = vi.mocked(registerWithUsername);
const updateMock = vi.mocked(db.update);
const warnMock = vi.mocked(logger.warn);
const infoMock = vi.mocked(logger.info);

const setMock = vi.fn();
const whereMock = vi.fn().mockResolvedValue(undefined);

/** 角色更新链桩:update().set().where() 三段各留断言面。 */
function stubUpdateChain(): void {
  setMock.mockClear();
  whereMock.mockClear();
  setMock.mockReturnValue({ where: whereMock });
  updateMock.mockReturnValue({ set: setMock } as never);
}

const VALID_USERNAME = "rootadmin";
const VALID_PASSWORD = "RootAdmin123";

beforeEach(() => {
  registerMock.mockReset();
  updateMock.mockReset();
  warnMock.mockReset();
  infoMock.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("bootstrapRootAdmin:环境变量门控", () => {
  it("未配置(username 与 password 均空)→ 跳过引导并留痕未配置提示", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", "");
    vi.stubEnv("ROOT_ADMIN_PASSWORD", "");

    await expect(bootstrapRootAdmin()).resolves.toBeUndefined();
    expect(warnMock).toHaveBeenCalledTimes(1);
    expect(warnMock.mock.calls[0][0]).toContain("ROOT_ADMIN_USERNAME");
    expect(registerMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("仅配置 username(password 缺失)→ 同样跳过引导", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", VALID_USERNAME);
    vi.stubEnv("ROOT_ADMIN_PASSWORD", "");

    await expect(bootstrapRootAdmin()).resolves.toBeUndefined();
    expect(registerMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("密码不满足规则(缺数字)→ 拒启抛错,不发起注册与角色更新", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", VALID_USERNAME);
    vi.stubEnv("ROOT_ADMIN_PASSWORD", "abcdefgh");

    await expect(bootstrapRootAdmin()).rejects.toThrow(/ROOT_ADMIN_PASSWORD/);
    expect(registerMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("账户名不满足规则(含连字符)→ 拒启抛错,不发起注册与角色更新", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", "root-admin");
    vi.stubEnv("ROOT_ADMIN_PASSWORD", VALID_PASSWORD);

    await expect(bootstrapRootAdmin()).rejects.toThrow(/ROOT_ADMIN_USERNAME/);
    expect(registerMock).not.toHaveBeenCalled();
    expect(updateMock).not.toHaveBeenCalled();
  });
});

describe("bootstrapRootAdmin:注册与角色确保", () => {
  it("配置合法且账户未注册 → 以凭据注册并把角色更新为管理员", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", VALID_USERNAME);
    vi.stubEnv("ROOT_ADMIN_PASSWORD", VALID_PASSWORD);
    registerMock.mockResolvedValue(undefined);
    stubUpdateChain();

    await expect(bootstrapRootAdmin()).resolves.toBeUndefined();
    expect(registerMock).toHaveBeenCalledWith({
      username: VALID_USERNAME,
      password: VALID_PASSWORD,
    });
    expect(updateMock).toHaveBeenCalledWith(user);
    expect(setMock).toHaveBeenCalledWith({ role: ADMIN_ROLE });
    expect(whereMock).toHaveBeenCalledTimes(1);
    expect(infoMock).toHaveBeenCalledWith(
      { username: VALID_USERNAME },
      "根管理员账户已创建",
    );
    expect(infoMock).toHaveBeenCalledWith(
      { username: VALID_USERNAME },
      "根管理员角色已确保",
    );
  });

  it("账户已注册(唯一冲突)→ 幂等:吞冲突仍确保角色", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", VALID_USERNAME);
    vi.stubEnv("ROOT_ADMIN_PASSWORD", VALID_PASSWORD);
    registerMock.mockRejectedValue(new ApiError(USERNAME_ALREADY_REGISTERED));
    stubUpdateChain();

    await expect(bootstrapRootAdmin()).resolves.toBeUndefined();
    expect(setMock).toHaveBeenCalledWith({ role: ADMIN_ROLE });
    expect(whereMock).toHaveBeenCalledTimes(1);
  });

  it("注册异常为非唯一冲突(DB 故障)→ 原样上抛,不执行角色更新", async () => {
    vi.stubEnv("ROOT_ADMIN_USERNAME", VALID_USERNAME);
    vi.stubEnv("ROOT_ADMIN_PASSWORD", VALID_PASSWORD);
    const original = new Error("connection refused");
    registerMock.mockRejectedValue(original);

    await expect(bootstrapRootAdmin()).rejects.toBe(original);
    expect(updateMock).not.toHaveBeenCalled();
  });
});
