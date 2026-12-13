/**
 * 日程 AI 删除确认 usecase(AC-3):创建段(条目校验 + requestId 落
 * Redis TTL)、标记段(本人 + 状态校验)、状态读取与删除执行段的确认
 * 断言。确认标记落 Redis(ADR-0007 可过期数据;TTL 当轮有效,BR-4),
 * 键按用户隔离(越权防线)。
 */
import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import { API_ERROR, ApiError } from "@/config/error";
import { db } from "@/config/db";
import { redis } from "@/config/redis";
import { AI_ERROR } from "@/share/ai/error";
import { calendarEntry } from "@/db/schema";

import type { CalendarConfirmRequestView } from "@/feature/calendar/validation";

/** 确认标记 TTL(秒):「当轮有效」的时限承载,15 分钟。 */
export const CALENDAR_CONFIRM_TTL_SECONDS = 900;

/** 确认标记值词汇:pending(待确认)/ confirmed(已确认)。 */
export const CALENDAR_CONFIRM_PENDING = "pending";
export const CALENDAR_CONFIRM_CONFIRMED = "confirmed";

/** 确认标记键:按用户隔离(跨用户标记互不可见)。 */
export function confirmDeleteKey(userId: string, requestId: string): string {
  return `confirm-delete:${userId}:${requestId}`;
}

/** 创建段(S-03①):条目存在且属本人校验(否则 NOT_FOUND)→ 生成
 *  requestId → 写 pending 标记(TTL)→ 回执卡片载荷 { requestId, entryId, title }。 */
export async function createConfirmRequest(
  userId: string,
  entryId: string,
): Promise<CalendarConfirmRequestView> {
  const rows = await db
    .select({ id: calendarEntry.id, title: calendarEntry.title })
    .from(calendarEntry)
    .where(
      and(eq(calendarEntry.id, entryId), eq(calendarEntry.userId, userId)),
    );
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }

  const requestId = randomUUID();
  await redis.set(
    confirmDeleteKey(userId, requestId),
    CALENDAR_CONFIRM_PENDING,
    "EX",
    CALENDAR_CONFIRM_TTL_SECONDS,
  );
  return { requestId, entryId, title: rows[0].title };
}

/** 标记段(S-03②):标记存在且属本人(否则 CALENDAR_CONFIRM_MISSING)
 *  → 值写 confirmed(重置 TTL);已终态重复标记幂等。 */
export async function markConfirmConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  const state = await getConfirmState(userId, requestId);
  if (state === null) {
    throw new ApiError(AI_ERROR.CALENDAR_CONFIRM_MISSING);
  }
  await redis.set(
    confirmDeleteKey(userId, requestId),
    CALENDAR_CONFIRM_CONFIRMED,
    "EX",
    CALENDAR_CONFIRM_TTL_SECONDS,
  );
}

/** 状态读取:裸读标记值(pending / confirmed / null=缺失或过期),供
 *  删除执行段断言与卡片失效态判定的服务端半边。 */
export async function getConfirmState(
  userId: string,
  requestId: string,
): Promise<string | null> {
  return redis.get(confirmDeleteKey(userId, requestId));
}

/** 删除执行段断言(BR-3/BR-4,deleteEntry AI 通道调用):标记缺失抛
 *  CALENDAR_CONFIRM_MISSING;非 confirmed 抛 CALENDAR_CONFIRM_REQUIRED。 */
export async function assertDeleteConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  const state = await getConfirmState(userId, requestId);
  if (state === null) {
    throw new ApiError(AI_ERROR.CALENDAR_CONFIRM_MISSING);
  }
  if (state !== CALENDAR_CONFIRM_CONFIRMED) {
    throw new ApiError(AI_ERROR.CALENDAR_CONFIRM_REQUIRED);
  }
}
