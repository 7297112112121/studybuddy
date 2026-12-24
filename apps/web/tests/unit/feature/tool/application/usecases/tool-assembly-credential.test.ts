/**
 * 工具装配清单凭据引用投射单测(AXY-58):内部工具行 credentialId 非空
 * 时装配项携带 credentialId(python 侧解析联网搜索密钥);为空时不带字段
 * 保持既有载荷兼容。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { db } from "@/config/db";
import { listToolAssembly } from "@/feature/tool/application/usecases/queries";

vi.mock("@/config/db", () => ({
  db: { select: vi.fn() },
}));

const selectMock = vi.mocked(db.select);

function stubAssembly(rows: unknown[]): void {
  selectMock.mockReturnValue({
    from: () => ({
      innerJoin: () => ({
        where: () => Promise.resolve(rows),
      }),
    }),
  } as never);
}

beforeEach(() => {
  selectMock.mockReset();
});

describe("listToolAssembly 内部工具凭据引用", () => {
  it("内部工具 credentialId 非空时装配项携带 credentialId", async () => {
    stubAssembly([
      {
        category: "internal",
        key: "web_search",
        name: "技术资料搜索",
        connectionConfig: null,
        credentialId: "cred-web-1",
      },
    ]);

    const assembly = await listToolAssembly("agt-1");

    expect(assembly).toEqual({
      tools: [
        {
          kind: "internal",
          key: "web_search",
          credentialId: "cred-web-1",
        },
      ],
    });
  });
});
