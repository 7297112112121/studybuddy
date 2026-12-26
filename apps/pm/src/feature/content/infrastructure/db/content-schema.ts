/**
 * 内容域 drizzle 表定义(ITEM-1 内容纳管)。
 * entry 为聚合根(BR-02 软删状态/version 版本戳并发),file 属唯一聚合;
 * audit_log 承载 EV-01~03 操作留痕(审计)。
 */
import {
  index,
  integer,
  pgEnum,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** entry 聚合内 (dir,name) 唯一索引名:唯一冲突判定(23505)引用同一常量。 */
export const ENTRY_DIR_NAME_INDEX_NAME = "entry_dir_name";
/** file 聚合内 (entryId,path) 唯一索引名:多文件包内路径唯一。 */
export const FILE_ENTRY_PATH_INDEX_NAME = "file_entry_path";

/** entry.type 值域:单文件文档 / 多文件包。 */
export const entryType = pgEnum("entry_type", ["doc", "package"]);
/** entry.status 值域(BR-02 软删,本期无恢复)。 */
export const entryStatus = pgEnum("entry_status", ["active", "deleted"]);

export const entry = pgTable(
  "entry",
  {
    id: text().primaryKey(),
    dir: text().notNull(),
    name: text().notNull(),
    type: entryType().notNull(),
    status: entryStatus().notNull().default("active"),
    /** BR-01 版本戳:active 态随保存递增,deleted 态不变。 */
    version: integer().notNull().default(1),
    createdBy: text().notNull(),
    updatedBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex(ENTRY_DIR_NAME_INDEX_NAME).on(t.dir, t.name)],
);

export const file = pgTable(
  "file",
  {
    id: text().primaryKey(),
    entryId: text()
      .notNull()
      .references(() => entry.id, { onDelete: "cascade" }),
    /** 包内相对路径;doc=真实文件名(ITEM-7 D-02,存量经迁移回填),package=包内路径。 */
    path: text().notNull(),
    content: text().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex(FILE_ENTRY_PATH_INDEX_NAME).on(t.entryId, t.path)],
);

/** 操作留痕(EV-01 entry.saved / EV-02 entry.deleted / EV-03 export.run)。 */
export const auditLog = pgTable("audit_log", {
  id: text().primaryKey(),
  actor: text().notNull(),
  action: text().notNull(),
  target: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
