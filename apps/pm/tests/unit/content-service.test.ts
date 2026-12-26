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
  listEntries,
  renameEntry,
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
          path: "ADR-0055.md",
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
          path: "ADR-0055.md",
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
          path: "ADR-0055.md",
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

  // —— ITEM-7 重命名/移动(D-03/C-05;骨架期 renameEntry 为红靶,实现归 plan_and_implement) ——

  it("S-19 doc 改文件名:版本+1 且审计留痕(D-03 正常臂,红靶)", async () => {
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
          path: "ADR-0055.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ],
      // 回流轮补链:邻居条目查询(空)
      [],
    );
    stubUpdateOk();
    stubInsertOk();
    const view = await renameEntry("u1", "e1", {
      fileName: "adr-0055-决策.md",
      version: 1,
    });
    expect(view.version).toBe(2);
  });

  it("S-20 package 整体改名:目录名变更版本+1(D-03,红靶)", async () => {
    stubSelectRows(
      [
        {
          id: "e2",
          dir: ".agents/skills",
          name: "demo-pkg",
          type: "package",
          status: "active",
          version: 3,
          updatedAt: new Date(),
        },
      ],
      // 回流轮补链:邻居条目查询(空)
      [],
    );
    stubUpdateOk();
    stubInsertOk();
    const view = await renameEntry("u1", "e2", {
      name: "demo-pkg-2",
      version: 3,
    });
    expect(view.version).toBe(4);
  });

  it("S-21 doc 移动目录:dir 变更版本+1(D-03,红靶)", async () => {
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
      // 回流轮补链:自身文件查询(doc 计算现根需要)
      [
        {
          id: "f1",
          entryId: "e1",
          path: "ADR-0055.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ],
      // 回流轮补链:邻居条目查询(空)
      [],
    );
    stubUpdateOk();
    stubInsertOk();
    const view = await renameEntry("u1", "e1", {
      dir: "docs/root",
      version: 1,
    });
    expect(view.dir).toBe("docs/root");
    expect(view.version).toBe(2);
  });

  it("S-22 版本戳过期:拒绝并发冲突码(C-05 冲突臂,红靶)", async () => {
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
      renameEntry("u1", "e1", { fileName: "x.md", version: 1 }),
    ).rejects.toMatchObject({ code: "CONCURRENT_CONFLICT" });
  });

  it("S-23 目标文件名与包内既有路径冲突:拒绝且不覆盖(BR-01,红靶)", async () => {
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
          path: "占位.md",
          content: "既有",
          updatedAt: new Date(),
        },
      ],
    );
    await expect(
      renameEntry("u1", "e1", { fileName: "占位.md", version: 1 }),
    ).rejects.toMatchObject({ code: "PATH_CONFLICT" });
  });

  it("S-24 条目不存在:NOT_FOUND(红靶)", async () => {
    stubSelectRows([]);
    await expect(
      renameEntry("u1", "missing", { fileName: "x.md", version: 1 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  // —— ITEM-7 真名接线(D-01/D-04/D-07;纯表达式接线,绿靶验证设计落点) ——

  it("S-25 新建 doc 携 fileName:初始文件为自定义文件名(D-01)", async () => {
    const insertValues = vi.fn(
      async (_arg: Record<string, unknown>) => undefined,
    );
    dbStub.insert.mockReturnValue({ values: insertValues });
    const detail = await createEntry("u1", {
      dir: "docs/adr",
      name: "ADR-0055",
      type: "doc",
      fileName: "自定义名.md",
    });
    expect(detail.files[0]?.path).toBe("自定义名.md");
    // 第二次 insert=file(第一次 entry,末次审计),按调用序断言
    expect(insertValues.mock.calls[1]?.[0]).toEqual(
      expect.objectContaining({ path: "自定义名.md" }),
    );
  });

  it("S-26 保存缺省路径=doc 当前真实文件名(D-09;观测量=文件行就地 update,开发者裁定修订)", async () => {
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
          path: "决策记录.md",
          content: "旧",
          updatedAt: new Date(),
        },
      ],
    );
    // 捕获两次 update.set:第一次 entry 版本推进,第二次 file 就地写(真实路径在 where 过滤)
    const setCalls: Record<string, unknown>[] = [];
    dbStub.update.mockImplementation(() => ({
      set: vi.fn((arg: Record<string, unknown>) => {
        setCalls.push(arg);
        return { where: vi.fn(async () => undefined) };
      }),
    }));
    const insertValues = vi.fn(async () => undefined);
    dbStub.insert.mockReturnValue({ values: insertValues });
    await saveEntry("u1", "e1", { content: "新正文", version: 1 });
    // 正确行为=file 行就地 update(仅审计一次 insert);旧约定名兜底会幽灵 insert content.md 行
    expect(insertValues.mock.calls).toHaveLength(1);
    expect(setCalls[1]).toEqual({
      content: "新正文",
      updatedAt: expect.any(Date),
    });
  });

  it("S-27 导出按真实文件名落盘:dir/fileName,不再 name.md 硬拼(D-04)", async () => {
    const exportDir = process.env.EXPORT_DIR as string;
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
          path: "决策记录.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ]),
    });
    stubInsertOk();
    await exportAll("u1");
    await expect(
      access(join(exportDir, "docs", "adr", "决策记录.md")),
    ).resolves.toBeUndefined();
    await expect(
      access(join(exportDir, "docs", "adr", "ADR-0055.md")),
    ).rejects.toThrow();
  });

  it("S-28 列表视图 doc 携 fileName,package 不设(D-07)", async () => {
    // 第一链(entry)带 where,第二链(file 全量)无 where 直返行集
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
          {
            id: "e2",
            dir: ".agents/skills",
            name: "demo-pkg",
            type: "package",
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
          path: "决策记录.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ]),
    });
    const views = await listEntries("u1", {});
    expect(views.find((view) => view.id === "e1")?.fileName).toBe(
      "决策记录.md",
    );
    expect(views.find((view) => view.id === "e2")?.fileName).toBeUndefined();
  });

  // —— 回流轮 R1(F-1:跨条目占用检查;根路径投影 doc=dir/fileName、package=dir/name) ——

  it("S-29 doc 移动+改名目标被其他 doc 占用:拒绝且不覆盖(F-1 复现,红靶)", async () => {
    stubSelectRows(
      [
        {
          id: "e1",
          dir: "docs/adr",
          name: "ADR-0055决策记录",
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
          path: "adr-0055-决策.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ],
      // 邻居链:同目录(docs/release)其他 active 条目
      [
        {
          id: "e2",
          dir: "docs/release",
          name: "release-notes",
          type: "doc",
          status: "active",
          version: 2,
          updatedAt: new Date(),
        },
      ],
      // 邻居 doc 文件链
      [
        {
          id: "f2",
          entryId: "e2",
          path: "changelog-v2.md",
          content: "被占用",
          updatedAt: new Date(),
        },
      ],
    );
    await expect(
      renameEntry("u1", "e1", {
        dir: "docs/release",
        fileName: "changelog-v2.md",
        version: 1,
      }),
    ).rejects.toMatchObject({ code: "PATH_CONFLICT" });
  });

  it("S-30 doc 移动目标根与同目录 package 名相等:拒绝(红靶)", async () => {
    stubSelectRows(
      [
        {
          id: "e1",
          dir: "docs/adr",
          name: "ADR-0055决策记录",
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
          path: "adr-0055-决策.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ],
      [
        {
          id: "e3",
          dir: "docs/release",
          name: "adr-0055-决策.md",
          type: "package",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
    );
    await expect(
      renameEntry("u1", "e1", { dir: "docs/release", version: 1 }),
    ).rejects.toMatchObject({ code: "PATH_CONFLICT" });
  });

  it("S-31 package 改名目标与同目录 doc 文件名相等:拒绝(红靶)", async () => {
    stubSelectRows(
      [
        {
          id: "e3",
          dir: "docs/specs",
          name: "api-specs",
          type: "package",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
      // 邻居链(docs/specs):doc 条目
      [
        {
          id: "e4",
          dir: "docs/specs",
          name: "规格说明",
          type: "doc",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
      // 邻居 doc 文件链
      [
        {
          id: "f4",
          entryId: "e4",
          path: "interface-specs.md",
          content: "",
          updatedAt: new Date(),
        },
      ],
    );
    await expect(
      renameEntry("u1", "e3", { name: "interface-specs.md", version: 1 }),
    ).rejects.toMatchObject({ code: "PATH_CONFLICT" });
  });

  it("S-32 目标根未变化(仅携版本/no-op):不误拒(红靶)", async () => {
    stubSelectRows(
      [
        {
          id: "e1",
          dir: "docs/adr",
          name: "ADR-0055决策记录",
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
          path: "adr-0055-决策.md",
          content: "正文",
          updatedAt: new Date(),
        },
      ],
      // 邻居含根路径与目标根相等者,但目标根=现根,须跳过检查
      [
        {
          id: "e5",
          dir: "docs/adr",
          name: "adr-0055-决策.md",
          type: "package",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
    );
    stubUpdateOk();
    stubInsertOk();
    const view = await renameEntry("u1", "e1", { version: 1 });
    expect(view.version).toBe(2);
  });

  it("S-33 package 移动目标与同目录 package 同名:拒绝(红靶)", async () => {
    stubSelectRows(
      [
        {
          id: "e3",
          dir: "docs/specs",
          name: "api-specs",
          type: "package",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
      [
        {
          id: "e6",
          dir: "docs/governance",
          name: "api-specs",
          type: "package",
          status: "active",
          version: 1,
          updatedAt: new Date(),
        },
      ],
    );
    await expect(
      renameEntry("u1", "e3", { dir: "docs/governance", version: 1 }),
    ).rejects.toMatchObject({ code: "PATH_CONFLICT" });
  });
});
