/**
 * 编号域读用例(D-01/D-05):直调 db。
 * 类型列表排除 deleted(BR-05);占用列表按类型全量(软删类型的占用
 * 记录保留只读,C-03);类型不存在或已软删归 NOT_FOUND。
 */
import { asc, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { issuedNumber, numberingType } from "@/db/schema";
import type {
  IssuedNumberView,
  NumberingTypeView,
} from "@/feature/numbering/validation";

/** 列出编号类型(active 过滤),含内置与自定义,附已发编号数 */
export async function listNumberingTypes(
  _userId: string,
): Promise<NumberingTypeView[]> {
  void _userId;
  const typeRows = await db
    .select()
    .from(numberingType)
    .where(eq(numberingType.status, "active"));
  const issuedRows = await db.select().from(issuedNumber);
  return typeRows.map((row) => ({
    id: row.id,
    typeKey: row.typeKey,
    isBuiltin: row.isBuiltin,
    baselineMax: row.baselineMax,
    status: row.status,
    issuedCount: issuedRows.filter((r) => r.typeId === row.id).length,
    createdAt: row.createdAt.toISOString(),
  }));
}

/** 列出某类型的占用编号(issuedAt 升序);类型不存在抛 NOT_FOUND;
 * 软删类型的占用记录保留只读可见(design 4.2 状态不变量)。 */
export async function listIssuedNumbers(
  _userId: string,
  typeId: string,
): Promise<IssuedNumberView[]> {
  void _userId;
  const typeRows = await db
    .select()
    .from(numberingType)
    .where(eq(numberingType.id, typeId));
  if (typeRows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  const rows = await db
    .select()
    .from(issuedNumber)
    .where(eq(issuedNumber.typeId, typeId))
    .orderBy(asc(issuedNumber.issuedAt));
  return rows.map((row) => ({
    id: row.id,
    typeId: row.typeId,
    number: row.number,
    issuedBy: row.issuedBy,
    issuedAt: row.issuedAt.toISOString(),
  }));
}
