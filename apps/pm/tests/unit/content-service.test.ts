/**
 * 内容域写用例单测(S-01~S-06;S-02 经裁定改 schema 层断言)。
 * mock 边界:被测层 service 的相邻依赖是 db 模块(单测纪律),桩链供数;
 * S-06 经 EXPORT_DIR 指向临时目录真写文件(BR-03 落盘行为)。
 */
import { mkdtempSync } from "node:fs";
import { access, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

const dbStub = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/config/db", () => ({
  db: dbStub,
}));

import {
  entryCreateInputSchema,
  entrySaveInputSchema,
} from "@/feature/content";
import {
  createEntry,
  deleteEntry,
  exportAll,
  saveEntry,
} from "@/feature/content";

/** 桩链:insert(...).values(...) 恒成功 */
function stubInsertOk(): void {
  dbStub.insert.mockReturnValue({ values: vi.fn(async () => undefined) });
}

/** 桩链:update(...).set(...).where(...) 恒成功 */
function stubUpdateOk(): void {
  dbStub.update.mockReturnValue({
    set: vi.fn(() => ({ where: vi.fn(async () => undefined) })),
  });
}

/** 桩链:select().from().where() 逐次返回给定行集 */
function stubSelectRows(...rowSets: Record<string, unknown>[][]): void {
  for (const rows of rowSets) {
    dbStub.select.mockReturnValueOnce({
      from: vi.fn(() => ({ where: vi.fn(async () => rows) })),
    });
  }
}

describe("内容域写用例", () => {
  beforeEach(() => {
    dbStub.select.mockReset();
    dbStub.insert.mockReset();
    dbStub.update.mockReset();
    process.env.EXPORT_DIR = mkdtempSync(join(tmpdir(), "pm-export-"));
  });

  it("S-01 新建落在纳管目录内,初始 active 且版本戳为 1", async () => {
    stubInsertOk();
    const detail = await createEntry("u1", {
      dir: "docs/adr",
      name: "ADR-0055",
      type: "doc",
      content: "正文",
    });
    expect(detail.entry.status).toBe("active");
    expect(detail.entry.version).toBe(1);
    expect(detail.files.length).toBe(1);
  });

  it("S-02 新建目录越界(BR-05)由请求契约 schema 拒绝", () => {
    const parsed = entryCreateInputSchema.safeParse({
      dir: "scripts",
      name: "x",
      type: "doc",
    });
    expect(parsed.success).toBe(false);
  });

  it("S-03 保存版本戳一致:写入成功且版本递增(BR-01 正常臂)", async () => {
    stubSelectRows(
      [
        {
          id: "e1",
          dir: "docs/adr",
          name: "ADR-0055",
          type: "doc",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
      [
        {
          id: "f1",
          entryId: "e1",
          path: "content.md",
          content: "旧",
          updatedAt: new Date(),
        },
      ],
    );
    stubUpdateOk();
    stubInsertOk();
    const view = await saveEntry("u1", "e1", { content: "新正文", version: 1 });
    expect(view.version).toBe(2);
  });

  it("S-04 保存版本戳过期:拒绝并归一并发冲突码(BR-01 冲突臂)", async () => {
    stubSelectRows([
      {
        id: "e1",
        dir: "docs/adr",
        name: "ADR-0055",
        type: "doc",
        status: "active",
        version: 2,
        updatedAt: new Date(),
      },
    ]);
    await expect(
      saveEntry("u1", "e1", { content: "旧底新写", version: 1 }),
    ).rejects.toMatchObject({ code: "CONCURRENT_CONFLICT" });
  });

  it("S-05 删除为软删:再保存按目标不存在处理(BR-02)", async () => {
    stubSelectRows([
      {
        id: "e1",
        dir: "docs/adr",
        name: "ADR-0055",
        type: "doc",
        status: "active",
        version: 2,
        updatedAt: new Date(),
      },
    ]);
    stubUpdateOk();
    stubInsertOk();
    await deleteEntry("u1", "e1");

    stubSelectRows([
      {
        id: "e1",
        dir: "docs/adr",
        name: "ADR-0055",
        type: "doc",
        status: "deleted",
        version: 2,
        updatedAt: new Date(),
      },
    ]);
    await expect(
      saveEntry("u1", "e1", { content: "x", version: 2 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("S-06 导出产出全量快照并返回导出时间与条数(BR-03)", async () => {
    // 第一链带 where(active 过滤),第二链(file 全量)无 where 直返行集
    dbStub.select.mockReturnValueOnce({
      from: vi.fn(() => ({
        where: vi.fn(async () => [
          {
            id: "e1",
            dir: "docs/adr",
            name: "ADR-0055",
            type: "doc",
            status: "active",
            version: 1,
            updatedAt: new Date(),
          },
        ]),
      })),
    });
    dbStub.select.mockReturnValueOnce({
      from: vi.fn(async () => [
        {
          id: "f1",
          entryId: "e1",
          path: "content.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ]),
    });
    stubInsertOk();
    const result = await exportAll("u1");
    expect(result.exportedAt).toEqual(expect.any(String));
    expect(result.count).toBe(1);
  });

  it("S-16 保存新路径(包内新文件)按 upsert 落库,不静默丢失(AC-3)", async () => {
    stubSelectRows(
      [
        {
          id: "e1",
          dir: ".agents/skills",
          name: "demo-pkg",
          type: "package",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
      [],
    );
    stubUpdateOk();
    const insertValues = vi.fn(async () => undefined);
    dbStub.insert.mockReturnValue({ values: insertValues });
    const view = await saveEntry("u1", "e1", {
      path: "SKILL.md",
      content: "包体",
      version: 1,
    });
    expect(view.version).toBe(2);
    expect(insertValues).toHaveBeenCalledWith(
      expect.objectContaining({
        entryId: "e1",
        path: "SKILL.md",
        content: "包体",
      }),
    );
  });

  it("S-17 保存 path 为包内相对路径:子目录放行,逃逸段拒绝", () => {
    expect(
      entrySaveInputSchema.safeParse({
        path: "references/step.md",
        content: "x",
        version: 1,
      }).success,
    ).toBe(true);
    expect(
      entrySaveInputSchema.safeParse({
        path: "../escape.md",
        content: "x",
        version: 1,
      }).success,
    ).toBe(false);
    expect(
      entrySaveInputSchema.safeParse({
        path: "/abs.md",
        content: "x",
        version: 1,
      }).success,
    ).toBe(false);
    expect(
      entrySaveInputSchema.safeParse({
        path: "a\\b.md",
        content: "x",
        version: 1,
      }).success,
    ).toBe(false);
  });

  it("S-18 导出清理导出区孤儿文件与空目录(BR-03 全量快照一致,D-ACC-3)", async () => {
    const exportDir = process.env.EXPORT_DIR as string;
    await mkdir(join(exportDir, "docs", "root"), { recursive: true });
    await writeFile(join(exportDir, "docs", "root", "stale.md"), "旧", "utf8");
    dbStub.select.mockReturnValueOnce({
      from: vi.fn(() => ({
        where: vi.fn(async () => [
          {
            id: "e1",
            dir: "docs/adr",
            name: "ADR-0055",
            type: "doc",
            status: "active",
            version: 1,
            updatedAt: new Date(),
          },
        ]),
      })),
    });
    dbStub.select.mockReturnValueOnce({
      from: vi.fn(async () => [
        {
          id: "f1",
          entryId: "e1",
          path: "content.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ]),
    });
    stubInsertOk();
    await exportAll("u1");
    await expect(
      access(join(exportDir, "docs", "root", "stale.md")),
    ).rejects.toThrow();
    await expect(access(join(exportDir, "docs", "root"))).rejects.toThrow();
  });
});
