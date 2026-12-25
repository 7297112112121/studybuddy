/**
 * CLI 同步用例单测(ITEM-3;listAllActive 全量投影 / commitFile 定位转发)。
 * mock 边界:被测层相邻依赖 db 模块(单测纪律),桩链供数。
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

import { commitFile, listAllActive } from "@/feature/content";
import { API_ERROR } from "@/config/error";
import { CONTENT_ERROR } from "@/feature/content/error";

function stubSelectRows(...rowSets: Record<string, unknown>[][]): void {
  for (const rows of rowSets) {
    dbStub.select.mockReturnValueOnce({
      from: vi.fn(() => ({ where: vi.fn(async () => rows) })),
    });
  }
}

function stubInsertOk(): void {
  dbStub.insert.mockReturnValue({ values: vi.fn(async () => undefined) });
}

function stubUpdateOk(): void {
  dbStub.update.mockReturnValue({
    set: vi.fn(() => ({ where: vi.fn(async () => undefined) })),
  });
}

const activeRow = {
  id: "e1",
  dir: "docs/root",
  name: "guide",
  type: "doc",
  status: "active",
  version: 3,
  createdBy: "u1",
  updatedBy: "u1",
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe("listAllActive(全量投影,BR-04)", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
  });

  it("active 聚合与组成文件组装为快照", async () => {
    stubSelectRows(
      [activeRow],
      [
        {
          id: "f1",
          entryId: "e1",
          path: "content.md",
          content: "正文",
          updatedAt: new Date(0),
        },
      ],
    );
    await expect(listAllActive()).resolves.toEqual({
      entries: [
        {
          dir: "docs/root",
          name: "guide",
          version: 3,
          type: "doc",
          files: [{ path: "content.md", content: "正文" }],
        },
      ],
    });
  });
});

describe("commitFile(逐文件提交,BR-02/Boundary-3)", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
    dbStub.insert.mockReset();
    dbStub.update.mockReset();
  });

  it("版本一致→转发既有写链,返回 version+1", async () => {
    stubSelectRows([{ ...activeRow }]); // commitFile 按 (dir,name) 定位
    stubSelectRows([{ ...activeRow }]); // saveEntry 再读当前行
    stubUpdateOk();
    stubSelectRows([]); // saveEntry 查目标 file
    stubInsertOk();
    stubInsertOk();
    await expect(
      commitFile("u1", {
        dir: "docs/root",
        name: "guide",
        path: "content.md",
        content: "新正文",
        version: 3,
      }),
    ).resolves.toMatchObject({ version: 4 });
  });

  it("版本不一致→CONCURRENT_CONFLICT(BR-02)", async () => {
    stubSelectRows([{ ...activeRow }]);
    stubSelectRows([{ ...activeRow }]);
    await expect(
      commitFile("u1", {
        dir: "docs/root",
        name: "guide",
        path: "content.md",
        content: "旧版本写入",
        version: 2,
      }),
    ).rejects.toMatchObject({ code: CONTENT_ERROR.CONCURRENT_CONFLICT });
  });

  it("(dir,name) 不存在→NOT_FOUND(引导管理端先建)", async () => {
    stubSelectRows([]);
    await expect(
      commitFile("u1", {
        dir: "docs/root",
        name: "missing",
        path: "content.md",
        content: "x",
        version: 1,
      }),
    ).rejects.toMatchObject({ code: API_ERROR.NOT_FOUND });
  });
});
