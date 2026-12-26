/**
 * 内容域读用例(D-02):直调 db,数据流不变。
 * 列表排除 deleted(BR-02);详情含全部组成文件;deleted 详情按不存在处理。
 */
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/config/db";
import { file, entry } from "@/db/schema";
import { ApiError } from "@/config/error";
import { API_ERROR } from "@/config/error";
import type {
  EntryDetail,
  EntryDir,
  EntryView,
  SyncPullEntry,
  SyncPullSnapshot,
} from "@/feature/content/validation";

/** 列出纳管内容项(active 过滤,C-04/BR-02),可按目录过滤 */
export async function listEntries(
  userId: string,
  input: { dir?: EntryDir },
): Promise<EntryView[]> {
  void userId;
  const rows = await db
    .select()
    .from(entry)
    .where(
      input.dir
        ? and(eq(entry.status, "active"), eq(entry.dir, input.dir))
        : eq(entry.status, "active"),
    );
  const fileRows = await db.select().from(file);
  return rows.map((row) => {
    const owned = fileRows.filter((f) => f.entryId === row.id);
    return {
      id: row.id,
      dir: row.dir as EntryView["dir"],
      name: row.name,
      type: row.type,
      status: row.status,
      version: row.version,
      fileCount: owned.length,
      // doc 唯一文件真实文件名(ITEM-7 D-07,树分型直显)
      fileName: row.type === "doc" ? owned[0]?.path : undefined,
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

/** 读取单条详情(含全部组成文件);不存在或已删除归 NOT_FOUND(切面) */
export async function getEntry(
  userId: string,
  entryId: string,
): Promise<EntryDetail> {
  void userId;
  const rows = await db.select().from(entry).where(eq(entry.id, entryId));
  const current = rows[0];
  if (!current || current.status === "deleted") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const fileRows = await db
    .select()
    .from(file)
    .where(eq(file.entryId, entryId));
  return {
    entry: {
      id: current.id,
      dir: current.dir as EntryView["dir"],
      name: current.name,
      type: current.type,
      status: current.status,
      version: current.version,
      fileCount: fileRows.length,
      // doc 唯一文件真实文件名(ITEM-7 D-07)
      fileName: current.type === "doc" ? fileRows[0]?.path : undefined,
      updatedAt: current.updatedAt.toISOString(),
    },
    files: fileRows.map((f) => ({
      id: f.id,
      path: f.path,
      content: f.content,
      updatedAt: f.updatedAt.toISOString(),
    })),
  };
}

/**
 * CLI 全量拉取读用例(ITEM-3,D-01/BR-04):全部 active 聚合及组成文件,
 * 供 sync/pull 端点组装投影快照;deleted 不出现,响应体积基线记录(BR-09)。
 */
export async function listAllActive(): Promise<SyncPullSnapshot> {
  const entryRows = await db
    .select()
    .from(entry)
    .where(eq(entry.status, "active"));
  if (entryRows.length === 0) {
    return { entries: [] };
  }
  const fileRows = await db
    .select({
      entryId: file.entryId,
      path: file.path,
      content: file.content,
    })
    .from(file)
    .where(
      inArray(
        file.entryId,
        entryRows.map((row) => row.id),
      ),
    );
  const filesByEntry = new Map<string, { path: string; content: string }[]>();
  for (const row of fileRows) {
    const bucket = filesByEntry.get(row.entryId) ?? [];
    bucket.push({ path: row.path, content: row.content });
    filesByEntry.set(row.entryId, bucket);
  }
  return {
    entries: entryRows.map((row) => ({
      dir: row.dir as EntryDir,
      name: row.name,
      version: row.version,
      type: row.type as SyncPullEntry["type"],
      files: filesByEntry.get(row.id) ?? [],
    })),
  };
}
