/**
 * 平台凭据引用清单并集单测(AXY-58):模型配置与工具域凭据引用合并去重
 * (ownerId+credentialId),供 python 跨属主解析联网搜索密钥。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { listPlatformCredentialRefs } from "@/feature/model-config/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

function stubFrom(rows: unknown[]): never {
  return { from: () => Promise.resolve(rows) } as never;
}

beforeEach(() => {
  selectMock.mockReset();
});

describe("listPlatformCredentialRefs 并集", () => {
  it("合并模型配置与工具域凭据引用并按 (ownerId, credentialId) 去重", async () => {
    selectMock
      .mockReturnValueOnce(
        stubFrom([{ ownerId: "admin-1", credentialId: "cred-model" }]),
      )
      .mockReturnValueOnce(
        stubFrom([
          { ownerId: "admin-2", credentialId: "cred-tool" },
          { ownerId: "admin-1", credentialId: "cred-model" },
        ]),
      );

    const refs = await listPlatformCredentialRefs();

    expect(refs).toEqual([
      { ownerId: "admin-1", credentialId: "cred-model" },
      { ownerId: "admin-2", credentialId: "cred-tool" },
    ]);
  });
});
