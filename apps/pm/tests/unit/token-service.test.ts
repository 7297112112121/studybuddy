/**
 * CLI 令牌用例单测(ITEM-3;issueToken 签发覆盖/verifyToken 摘要校验)。
 * mock 边界:db 模块桩(单测纪律);摘要比对用 node:crypto 真值。
 */
import { createHash, randomBytes } from "node:crypto";

import { beforeEach, describe, expect, it, vi } from "vitest";

const dbStub = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: dbStub,
}));

import { issueToken, verifyToken } from "@/feature/auth";

function sha256(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

describe("issueToken(D-03/C-02/D-06)", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
    dbStub.insert.mockReset();
  });

  it("返回 ≥32 字符随机令牌(B-03)", async () => {
    dbStub.insert.mockReturnValue({
      values: vi.fn(() => ({
        onConflictDoUpdate: vi.fn(async () => undefined),
      })),
    });
    const first = await issueToken("u1");
    expect(first.token.length).toBeGreaterThanOrEqual(32);
    const second = await issueToken("u1");
    expect(second.token).not.toBe(first.token);
  });

  it("落库摘要=SHA-256(token) 且明文不落库(C-02)", async () => {
    const values = vi.fn(
      () => ({ onConflictDoUpdate: vi.fn(async () => undefined) }) as unknown,
    );
    dbStub.insert.mockReturnValue({ values });
    const { token } = await issueToken("u1");
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ userId: "u1", tokenHash: sha256(token) }),
    );
  });
});

describe("verifyToken(BR-05)", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
  });

  it("摘要命中→userId", async () => {
    const token = randomBytes(24).toString("hex");
    dbStub.select.mockReturnValue({
      from: vi.fn(() => ({
        where: vi.fn(async () => [{ userId: "u1", tokenHash: sha256(token) }]),
      })),
    });
    await expect(verifyToken(token)).resolves.toBe("u1");
  });

  it("未命中→null(切面归一 UNAUTHORIZED)", async () => {
    dbStub.select.mockReturnValue({
      from: vi.fn(() => ({ where: vi.fn(async () => []) })),
    });
    await expect(verifyToken("bad-token")).resolves.toBeNull();
  });
});
