/**
 * 内容域写用例(D-03~D-06):直调 db,数据流不变。
 * BR-01 版本戳并发(BR-01)、BR-02 软删、BR-03 导出全量快照;
 * BR-05 目录范围由契约切面 zod 承载(边界校验,业务层不复验,裁定记录见
 * plan.md 执行记录与 design.md 第 6 节)。契约化错误经 ApiError 抛出。
 */
import { randomUUID } from "node:crypto";

import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { auditLog, entry, file } from "@/db/schema";
import { API_ERROR, ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { CONTENT_ERROR, PG_UNIQUE_VIOLATION } from "@/feature/content/error";
import {
  DOC_DEFAULT_PATH,
  type EntryDetail,
  type EntryView,
  type ExportResult,
  type SyncCommitInput,
} from "@/feature/content/validation";

/** 审计动作词汇(EV-01~03) */
const AUDIT_ENTRY_SAVED = "entry.saved";
const AUDIT_ENTRY_DELETED = "entry.deleted";
const AUDIT_EXPORT_RUN = "export.run";

function toView(row: typeof entry.$inferSelect, fileCount: number): EntryView {
  return {
    id: row.id,
    dir: row.dir as EntryView["dir"],
    name: row.name,
    type: row.type,
    status: row.status,
    version: row.version,
    fileCount,
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function writeAudit(
  userId: string,
  action: string,
  target: string,
): Promise<void> {
  await db.insert(auditLog).values({
    id: randomUUID(),
    actor: userId,
    action,
    target,
    createdAt: new Date(),
  });
}

/** 新建内容项:建 entry(active,version=1)+初始 file(doc 缺省约定路径)+留痕 */
export async function createEntry(
  userId: string,
  input: {
    dir: string;
    name: string;
    type: "doc" | "package";
    content?: string;
  },
): Promise<EntryDetail> {
  const entryId = randomUUID();
  const fileId = randomUUID();
  const now = new Date();
  const initialPath = DOC_DEFAULT_PATH;
  try {
    await db.insert(entry).values({
      id: entryId,
      dir: input.dir,
      name: input.name,
      type: input.type,
      status: "active",
      version: 1,
      createdBy: userId,
      updatedBy: userId,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(file).values({
      id: fileId,
      entryId,
      path: initialPath,
      content: input.content ?? "",
      updatedAt: now,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === PG_UNIQUE_VIOLATION
    ) {
      throw new ApiError("INVALID_INPUT", {
        name: "content.error.nameTaken",
      });
    }
    throw error;
  }
  await writeAudit(userId, AUDIT_ENTRY_SAVED, entryId);
  const entryView: EntryView = {
    id: entryId,
    dir: input.dir as EntryView["dir"],
    name: input.name,
    type: input.type,
    status: "active",
    version: 1,
    fileCount: 1,
    updatedAt: now.toISOString(),
  };
  return {
    entry: entryView,
    files: [
      {
        id: fileId,
        path: initialPath,
        content: input.content ?? "",
        updatedAt: now.toISOString(),
      },
    ],
  };
}

/**
 * 保存内容(BR-01):版本戳与服务端一致才写入并递增+留痕;
 * 不一致抛 CONCURRENT_CONFLICT(409),客户端提示覆盖(以最新为底重存)或放弃。
 * path 缺省为 doc 约定路径(多文件包显式传路径,AC-3)。
 */
export async function saveEntry(
  userId: string,
  entryId: string,
  input: { path?: string; content: string; version: number },
): Promise<EntryView> {
  const rows = await db.select().from(entry).where(eq(entry.id, entryId));
  const current = rows[0];
  if (!current || current.status === "deleted") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  if (current.version !== input.version) {
    throw new ApiError(CONTENT_ERROR.CONCURRENT_CONFLICT);
  }
  const targetPath = input.path ?? DOC_DEFAULT_PATH;
  const now = new Date();
  await db
    .update(entry)
    .set({
      version: current.version + 1,
      updatedBy: userId,
      updatedAt: now,
    })
    .where(eq(entry.id, entryId));
  const fileRows = await db
    .select()
    .from(file)
    .where(and(eq(file.entryId, entryId), eq(file.path, targetPath)));
  if (fileRows.length > 0) {
    await db
      .update(file)
      .set({ content: input.content, updatedAt: now })
      .where(and(eq(file.entryId, entryId), eq(file.path, targetPath)));
  } else {
    await db.insert(file).values({
      id: randomUUID(),
      entryId,
      path: targetPath,
      content: input.content,
      updatedAt: now,
    });
  }
  await writeAudit(userId, AUDIT_ENTRY_SAVED, entryId);
  return toView(
    {
      ...current,
      version: current.version + 1,
      updatedBy: userId,
      updatedAt: now,
    },
    1,
  );
}

/** 删除内容(BR-02):软删 active→deleted+留痕;列表与导出立即排除 */
export async function deleteEntry(
  userId: string,
  entryId: string,
): Promise<void> {
  const rows = await db.select().from(entry).where(eq(entry.id, entryId));
  const current = rows[0];
  if (!current || current.status === "deleted") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  await db
    .update(entry)
    .set({ status: "deleted", updatedBy: userId, updatedAt: new Date() })
    .where(eq(entry.id, entryId));
  await writeAudit(userId, AUDIT_ENTRY_DELETED, entryId);
}

/**
 * 导出(BR-03):全量读 active Entry+File,写服务器导出区(UTF-8+LF)
 * 全量重建快照并清理孤儿文件与空目录(C-05 与库逐字一致,D-ACC-3);
 * 落盘失败折算 EXPORT_WRITE_FAILED,旧快照保留。
 */
export async function exportAll(userId: string): Promise<ExportResult> {
  const entryRows = await db
    .select()
    .from(entry)
    .where(eq(entry.status, "active"));
  const fileRows = await db.select().from(file);
  const exportDir = process.env.EXPORT_DIR ?? "data/exports";
  try {
    const written = new Set<string>();
    for (const row of entryRows) {
      const owned = fileRows.filter((f) => f.entryId === row.id);
      for (const f of owned) {
        const target =
          row.type === "package"
            ? join(exportDir, row.dir, row.name, f.path)
            : join(exportDir, row.dir, `${row.name}.md`);
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, f.content, "utf8");
        written.add(relative(exportDir, target));
      }
    }
    await removeOrphans(exportDir, exportDir, written);
  } catch (error) {
    logger.error({ err: error, stage: "export" }, "导出写导出区失败");
    throw new ApiError(CONTENT_ERROR.EXPORT_WRITE_FAILED);
  }
  await writeAudit(userId, AUDIT_EXPORT_RUN, String(entryRows.length));
  return { exportedAt: new Date().toISOString(), count: entryRows.length };
}

/** 递归清理导出区内不属于本次快照的文件,并移除清空后的目录 */
async function removeOrphans(
  exportDir: string,
  current: string,
  written: Set<string>,
): Promise<void> {
  const dirents = await readdir(current, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return null;
      }
      throw error;
    },
  );
  if (!dirents) {
    return;
  }
  for (const d of dirents) {
    const full = join(current, d.name);
    if (d.isDirectory()) {
      await removeOrphans(exportDir, full, written);
      const rest = await readdir(full);
      if (rest.length === 0) {
        await rm(full, { recursive: true });
      }
    } else if (!written.has(relative(exportDir, full))) {
      await rm(full);
    }
  }
}

/**
 * CLI 逐文件提交(ITEM-3,D-02/BR-02/BR-07):按 (dir,name) 定位 active 聚合
 * 后走既有 saveEntry 写链(版本戳并发+审计零重建);聚合不存在按 NOT_FOUND
 * 归一(引导管理端先建 entry),冲突与校验错误沿 saveEntry 语义向上。
 */
export async function commitFile(
  userId: string,
  input: SyncCommitInput,
): Promise<EntryView> {
  const rows = await db
    .select()
    .from(entry)
    .where(and(eq(entry.dir, input.dir), eq(entry.name, input.name)));
  const current = rows[0];
  if (!current || current.status === "deleted") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  return saveEntry(userId, current.id, {
    path: input.path,
    content: input.content,
    version: input.version,
  });
}
