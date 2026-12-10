/**
 * 用户角色域写路径服务:创建(同职位已有即转修改)、修改、删除;角色
 * 本体的框架形态是用户属主的框架 agent,删除时框架 agent 级联删其全部
 * 会话,角色行与对话记录一并移除;操作经 pino 留痕(操作者、角色、归属
 * 用户)。
 */
import { eq } from "drizzle-orm";

import {
  userCreateAgent,
  userDeleteAgent,
  userUpdateAgent,
} from "@/share/ai/agent-client";
import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { userRole } from "@/db/schema";
import { findPositionById } from "@/feature/position/application/usecases/queries";
import { USER_ROLE_ERROR } from "@/feature/user-role/error";
import {
  findUserRole,
  findUserRoleByPosition,
  type UserRoleRow,
} from "@/feature/user-role/application/usecases/queries";
import type {
  UserRoleUpsertInput,
  UserRoleUpdateInput,
  UserRoleView,
} from "@/feature/user-role/validation";

/** 归属断言:角色不存在或不属于该用户按未找到(NOT_FOUND)归一。 */
function assertOwned(
  row: UserRoleRow | undefined,
  userId: string,
): UserRoleRow {
  if (row === undefined || row.userId !== userId) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  return row;
}

function rowToView(row: UserRoleRow): UserRoleView {
  return {
    agentId: row.agentId,
    positionId: row.positionId,
    name: row.name,
    prompt: row.prompt,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 创建用户级角色:职位存在性校验,同职位已有角色转修改路径(不产生
 *  第二个);框架侧以用户会话创建属主 agent 后落 Next 侧行,框架成功而
 *  落库失败时补偿删框架 agent,保证不产生半生效。 */
export async function upsertUserRole(
  userId: string,
  input: UserRoleUpsertInput,
  cookie: string,
): Promise<UserRoleView> {
  const position = await findPositionById(input.positionId);
  if (position === undefined) {
    throw new ApiError(USER_ROLE_ERROR.POSITION_MISSING);
  }
  const existing = await findUserRoleByPosition(userId, input.positionId);
  if (existing !== undefined) {
    // 同职位再创建等同修改原角色:框架修改失败即整体失败,不落库
    await userUpdateAgent(
      existing.agentId,
      { name: input.name, systemPrompt: input.prompt },
      cookie,
    );
    const [updated] = await db
      .update(userRole)
      .set({ name: input.name, prompt: input.prompt, updatedAt: new Date() })
      .where(eq(userRole.agentId, existing.agentId))
      .returning();
    logger.info(
      { userId, agentId: existing.agentId, positionId: input.positionId },
      "用户级角色经再创建转修改",
    );
    return rowToView(updated);
  }
  const created = await userCreateAgent(
    { name: input.name, systemPrompt: input.prompt },
    cookie,
  );
  let row: UserRoleRow;
  try {
    [row] = await db
      .insert(userRole)
      .values({
        agentId: created.id,
        userId,
        positionId: input.positionId,
        name: input.name,
        prompt: input.prompt,
      })
      .returning();
  } catch (error) {
    // 框架成功而落库失败:补偿删框架 agent,避免悬空角色;补偿失败留痕
    // 后原样上抛,不以补偿结果掩盖落库故障
    try {
      await userDeleteAgent(created.id, cookie);
    } catch (compensationError) {
      logger.warn(
        { err: compensationError, agentId: created.id, userId },
        "补偿删框架 agent 失败",
      );
    }
    throw error;
  }
  logger.info(
    { userId, agentId: row.agentId, positionId: input.positionId },
    "用户级角色创建",
  );
  return rowToView(row);
}

/** 修改用户级角色:归属断言后框架侧修改属主 agent 名称与系统提示词,
 *  再更新本行,保证下一轮对话按新设定。 */
export async function updateUserRole(
  userId: string,
  agentId: string,
  input: UserRoleUpdateInput,
  cookie: string,
): Promise<UserRoleView> {
  const row = assertOwned(await findUserRole(agentId), userId);
  await userUpdateAgent(
    agentId,
    { name: input.name, systemPrompt: input.prompt },
    cookie,
  );
  const [updated] = await db
    .update(userRole)
    .set({
      name: input.name ?? row.name,
      prompt: input.prompt ?? row.prompt,
      updatedAt: new Date(),
    })
    .where(eq(userRole.agentId, agentId))
    .returning();
  logger.info({ userId, agentId }, "用户级角色修改");
  return rowToView(updated);
}

/** 删除用户级角色:归属断言后框架侧删除属主 agent(级联删全部会话,
 *  对话记录一并移除),再删本行;删除幂等(重复删除归一未找到)。 */
export async function deleteUserRole(
  userId: string,
  agentId: string,
  cookie: string,
): Promise<void> {
  const row = assertOwned(await findUserRole(agentId), userId);
  await userDeleteAgent(agentId, cookie);
  await db.delete(userRole).where(eq(userRole.agentId, agentId));
  logger.info(
    { userId, agentId, positionId: row.positionId },
    "用户级角色删除",
  );
}
