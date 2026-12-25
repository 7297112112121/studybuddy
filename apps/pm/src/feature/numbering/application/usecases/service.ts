/**
 * 编号域写用例(D-02~D-04/D-06):直调 db。
 * BR-02/BR-05 取号原子性=事务内 FOR UPDATE 锁类型行(方案 B,C-02),
 * BR-01 (type_id,number) 唯一索引为约束兜底(C-05);BR-03 前缀唯一
 * 含软删;BR-05 全类型软删;BR-06 基线只增不减。契约化错误经 ApiError。
 */
import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { issuedNumber, numberingType } from "@/db/schema";
import { PG_UNIQUE_VIOLATION } from "@/feature/content/error";
import { NUMBERING_ERROR } from "@/feature/numbering/error";
import type {
  IssueNumberResult,
  NumberingTypeView,
} from "@/feature/numbering/validation";

/** 唯一约束冲突判定:PG 协议错误携带 code 属性(非 Error 子类,窄化判定)。 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === PG_UNIQUE_VIOLATION
  );
}

/**
 * 新增自定义类型(BR-03):前缀全库唯一含软删(D-07),内置/自定义同一张表;
 * 重名抛 TYPE_KEY_TAKEN(409);并发窗口撞库内唯一索引同样折算 TYPE_KEY_TAKEN。
 */
export async function createNumberingType(
  userId: string,
  input: { typeKey: string },
): Promise<NumberingTypeView> {
  const existing = await db
    .select({ id: numberingType.id })
    .from(numberingType)
    .where(eq(numberingType.typeKey, input.typeKey));
  if (existing.length > 0) {
    throw new ApiError(NUMBERING_ERROR.TYPE_KEY_TAKEN);
  }
  const id = randomUUID();
  const now = new Date();
  try {
    await db.insert(numberingType).values({
      id,
      typeKey: input.typeKey,
      isBuiltin: false,
      baselineMax: 0,
      status: "active",
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(NUMBERING_ERROR.TYPE_KEY_TAKEN);
    }
    throw error;
  }
  return {
    id,
    typeKey: input.typeKey,
    isBuiltin: false,
    baselineMax: 0,
    status: "active",
    issuedCount: 0,
    createdAt: now.toISOString(),
  };
}

/**
 * 取号(BR-02/BR-04,EV-01):事务内 FOR UPDATE 锁类型行(方案 B),
 * 算 max(该类型最大已发号, baselineMax)+1 插占用行;类型不存在或
 * 已软删抛 NOT_FOUND;行锁串行化下仍撞唯一索引抛 ISSUE_CONFLICT(兜底)。
 */
export async function issueNumber(
  userId: string,
  typeId: string,
): Promise<IssueNumberResult> {
  return db.transaction(async (tx) => {
    const typeRows = await tx
      .select()
      .from(numberingType)
      .where(eq(numberingType.id, typeId))
      .for("update");
    const current = typeRows[0];
    if (!current || current.status === "deleted") {
      throw new ApiError(API_ERROR.NOT_FOUND);
    }
    const issuedRows = await tx
      .select({ number: issuedNumber.number })
      .from(issuedNumber)
      .where(eq(issuedNumber.typeId, typeId));
    const maxIssued = issuedRows.reduce(
      (acc, row) => Math.max(acc, row.number),
      0,
    );
    const next = Math.max(maxIssued, current.baselineMax) + 1;
    const id = randomUUID();
    const issuedAt = new Date();
    try {
      await tx.insert(issuedNumber).values({
        id,
        typeId,
        number: next,
        issuedBy: userId,
        issuedAt,
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError(NUMBERING_ERROR.ISSUE_CONFLICT);
      }
      throw error;
    }
    return { id, typeId, number: next, issuedAt: issuedAt.toISOString() };
  });
}

/**
 * CLI 通道按 typeKey 取号(BR-02/BR-04,取号语义与 issueNumber 同一写链):
 * active 类型按 key 定位,缺失或已软删归 NOT_FOUND,定位后委托 issueNumber
 * (事务内 FOR UPDATE 锁行不变)。
 */
export async function issueNumberByKey(
  userId: string,
  input: { typeKey: string },
): Promise<IssueNumberResult> {
  const rows = await db
    .select({ id: numberingType.id })
    .from(numberingType)
    .where(
      and(
        eq(numberingType.typeKey, input.typeKey),
        eq(numberingType.status, "active"),
      ),
    );
  const current = rows[0];
  if (!current) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  return issueNumber(userId, current.id);
}

/**
 * 删除类型(BR-05):确认弹窗在客户端,接口幂等软删 active→deleted;
 * 全部类型可删(含内置/已发编号),占用记录保留;不存在或已软删抛 NOT_FOUND。
 */
export async function deleteNumberingType(
  _userId: string,
  typeId: string,
): Promise<void> {
  const rows = await db
    .select()
    .from(numberingType)
    .where(eq(numberingType.id, typeId));
  const current = rows[0];
  if (!current || current.status === "deleted") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  await db
    .update(numberingType)
    .set({ status: "deleted", updatedAt: new Date() })
    .where(eq(numberingType.id, typeId));
}

/**
 * 录入/上调历史基线(BR-06):新值小于当前值抛 BASELINE_SHRINK(409);
 * 类型不存在或已软删抛 NOT_FOUND;回更新后视图。
 */
export async function updateNumberingBaseline(
  _userId: string,
  typeId: string,
  input: { baselineMax: number },
): Promise<NumberingTypeView> {
  const rows = await db
    .select()
    .from(numberingType)
    .where(eq(numberingType.id, typeId));
  const current = rows[0];
  if (!current || current.status === "deleted") {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  if (input.baselineMax < current.baselineMax) {
    throw new ApiError(NUMBERING_ERROR.BASELINE_SHRINK);
  }
  const now = new Date();
  await db
    .update(numberingType)
    .set({ baselineMax: input.baselineMax, updatedAt: now })
    .where(eq(numberingType.id, typeId));
  const issuedRows = await db
    .select({ number: issuedNumber.number })
    .from(issuedNumber)
    .where(eq(issuedNumber.typeId, typeId));
  return {
    id: current.id,
    typeKey: current.typeKey,
    isBuiltin: current.isBuiltin,
    baselineMax: input.baselineMax,
    status: current.status,
    issuedCount: issuedRows.length,
    createdAt: current.createdAt.toISOString(),
  };
}
