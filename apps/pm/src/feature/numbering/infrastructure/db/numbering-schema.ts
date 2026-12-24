/**
 * 编号域 drizzle 表定义(ITEM-2 编号分发)。
 * numbering_type 为聚合根(BR-05 软删状态/baseline_max 历史基线/BR-03
 * type_key 全库唯一含软删),issued_number 属唯一聚合;BR-01 同类型内
 * 编号唯一(type_id+number 唯一索引,BR-02 行锁的约束兜底)。
 */
import {
  boolean,
  integer,
  pgEnum,
  snakeCase,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

const pgTable = snakeCase.table;

/** numbering_type.type_key 全库唯一索引名:唯一冲突判定引用同一常量。 */
export const NUMBERING_TYPE_KEY_INDEX_NAME = "numbering_type_key";
/** issued_number (type_id,number) 唯一索引名:BR-01 并发兜底判定引用。 */
export const ISSUED_TYPE_NUMBER_INDEX_NAME = "issued_number_type_number";

/** numbering_type.status 值域(BR-05 软删,本期无恢复)。 */
export const numberingTypeStatus = pgEnum("numbering_type_status", [
  "active",
  "deleted",
]);

export const numberingType = pgTable(
  "numbering_type",
  {
    id: text().primaryKey(),
    /** 编号类型前缀,大写字母 2-10(BR-03/D-03),展示即编号前缀 */
    typeKey: text().notNull(),
    /** 内置预置类型(user/admin/item,D-05)标记 */
    isBuiltin: boolean().notNull().default(false),
    /** 历史已用最大编号基线(BR-04 顺延起点之一,BR-06 只增不减) */
    baselineMax: integer().notNull().default(0),
    status: numberingTypeStatus().notNull().default("active"),
    createdBy: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex(NUMBERING_TYPE_KEY_INDEX_NAME).on(t.typeKey)],
);

export const issuedNumber = pgTable(
  "issued_number",
  {
    id: text().primaryKey(),
    /** 归属类型;软删永不物理删,级联无场景(B-01) */
    typeId: text()
      .notNull()
      .references(() => numberingType.id),
    number: integer().notNull(),
    issuedBy: text().notNull(),
    issuedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex(ISSUED_TYPE_NUMBER_INDEX_NAME).on(t.typeId, t.number)],
);
