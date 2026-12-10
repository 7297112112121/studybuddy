/**
 * 职位域写路径服务:新增/修改/删除(硬删,删除即移出清单,不追溯已创建
 * 的用户级角色);名称唯一预检,重复归一输入无效(INVALID_INPUT);操作
 * 经 pino 留痕(操作者、对象)。
 */
import { and, eq, ne } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { modelConfig, position, positionModelBinding } from "@/db/schema";
import {
  PG_UNIQUE_VIOLATION_CODE,
  POSITION_NAME_UNIQUE_CONSTRAINT,
} from "@/feature/position/error";
import {
  findPositionById,
  rowToView,
} from "@/feature/position/application/usecases/queries";
import type {
  AdminPositionCreateInput,
  AdminPositionUpdateInput,
  PositionView,
} from "@/feature/position/validation";

/** 判定错误链上是否为职位名称唯一约束冲突(并发窗口穿过预检落 DB 层时)。 */
function isPositionNameUniqueViolation(error: unknown): boolean {
  let e = error as
    | { code?: string; constraint_name?: string; cause?: unknown }
    | null
    | undefined;
  while (e) {
    if (
      e.code === PG_UNIQUE_VIOLATION_CODE &&
      e.constraint_name === POSITION_NAME_UNIQUE_CONSTRAINT
    ) {
      return true;
    }
    e = e.cause as typeof e;
  }
  return false;
}

/** 新增职位:名称唯一预检,重复归一输入无效(INVALID_INPUT)。 */
export async function createPosition(
  input: AdminPositionCreateInput,
  operatorId: string,
): Promise<PositionView> {
  const duplicate = await db
    .select({ id: position.id })
    .from(position)
    .where(eq(position.name, input.name))
    .limit(1);
  if (duplicate.length > 0) {
    throw new ApiError(API_ERROR.INVALID_INPUT);
  }
  let row: InferSelectModel<typeof position>;
  try {
    [row] = await db
      .insert(position)
      .values({ name: input.name, basePrompt: input.basePrompt })
      .returning();
  } catch (error) {
    if (isPositionNameUniqueViolation(error)) {
      throw new ApiError(API_ERROR.INVALID_INPUT);
    }
    throw error;
  }
  logger.info({ operatorId, positionId: row.id }, "职位新增");
  return rowToView(row);
}

/** 修改职位:行未命中归一未找到(NOT_FOUND);名称变更时唯一预检排除自身。 */
export async function updatePosition(
  id: string,
  input: AdminPositionUpdateInput,
  operatorId: string,
): Promise<PositionView> {
  const row = await findPositionById(id);
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  if (input.name !== undefined && input.name !== row.name) {
    const duplicate = await db
      .select({ id: position.id })
      .from(position)
      .where(and(eq(position.name, input.name), ne(position.id, id)))
      .limit(1);
    if (duplicate.length > 0) {
      throw new ApiError(API_ERROR.INVALID_INPUT);
    }
  }
  let updated: InferSelectModel<typeof position>;
  try {
    [updated] = await db
      .update(position)
      .set({
        name: input.name ?? row.name,
        basePrompt: input.basePrompt ?? row.basePrompt,
        updatedAt: new Date(),
      })
      .where(eq(position.id, id))
      .returning();
  } catch (error) {
    if (isPositionNameUniqueViolation(error)) {
      throw new ApiError(API_ERROR.INVALID_INPUT);
    }
    throw error;
  }
  logger.info({ operatorId, positionId: id }, "职位修改");
  return rowToView(updated);
}

/** 删除职位(硬删);行未命中归一未找到(NOT_FOUND)。 */
export async function deletePosition(
  id: string,
  operatorId: string,
): Promise<void> {
  const row = await findPositionById(id);
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  await db.delete(position).where(eq(position.id, id));
  logger.info(
    { operatorId, positionId: id, positionName: row.name },
    "职位删除",
  );
}

/**
 * 设置职位绑定的模型配置:职位与模型配置行存在性校验(均归一未找到),
 * 绑定 upsert 写入幂等,null 即解除绑定;操作经 pino 留痕。
 */
export async function setPositionModelConfig(
  positionId: string,
  modelConfigId: string | null,
  operatorId: string,
): Promise<void> {
  const row = await findPositionById(positionId);
  if (row === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  if (modelConfigId !== null) {
    const [config] = await db
      .select({ id: modelConfig.id })
      .from(modelConfig)
      .where(eq(modelConfig.id, modelConfigId))
      .limit(1);
    if (config === undefined) {
      throw new ApiError(API_ERROR.NOT_FOUND);
    }
    await db
      .insert(positionModelBinding)
      .values({ positionId, modelConfigId })
      .onConflictDoUpdate({
        target: positionModelBinding.positionId,
        set: { modelConfigId },
      });
  } else {
    await db
      .delete(positionModelBinding)
      .where(eq(positionModelBinding.positionId, positionId));
  }
  logger.info({ operatorId, positionId, modelConfigId }, "职位模型绑定变更");
}
