/**
 * 计划 AI 删除确认 usecase(AC-4,S-06①/S-14):创建段(计划校验 +
 * requestId 落 Redis TTL)、删除执行段断言(未经确认不删除,BR-5;标记
 * 缺失即失效,BR-6)。确认标记落 Redis(ADR-0016 可过期数据;TTL 当轮
 * 有效,BR-6),键按用户隔离(越权防线)。
 *
 * 标记段复用既有 confirm-delete 链路(D-10 裁决:requestId 域无关,键
 * 词汇与 TTL 常量同款,由日历域 confirm usecase 单一承载;跨域 import
 * 对齐 plan 既有先例)。
 */
import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";

import { API_ERROR, ApiError } from "@/config/error";
import { db } from "@/config/db";
import { redis } from "@/config/redis";
import { AI_ERROR } from "@/share/ai/error";
import { plan } from "@/db/schema";

import {
  CALENDAR_CONFIRM_CONFIRMED,
  CALENDAR_CONFIRM_PENDING,
  CALENDAR_CONFIRM_TTL_SECONDS,
  confirmDeleteKey,
  getConfirmState,
} from "@/feature/calendar/application/usecases/confirm";

import type { PlanConfirmRequestView } from "@/feature/plan/validation";

/** 创建段(S-06①):计划存在且属本人校验(否则 NOT_FOUND)→ 生成
 *  requestId → 写 pending 标记(TTL 当轮有效)→ 回执卡片载荷
 *  { requestId, planId, planName }。 */
export async function createPlanConfirmRequest(
  userId: string,
  planId: string,
): Promise<PlanConfirmRequestView> {
  const rows = await db
    .select({ id: plan.id, name: plan.name })
    .from(plan)
    .where(and(eq(plan.id, planId), eq(plan.userId, userId)));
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
  return { requestId, planId, planName: rows[0]!.name };
}

/** 删除执行段断言(BR-5/BR-6,deletePlan AI 通道调用):标记缺失抛
 *  PLAN_CONFIRM_MISSING;非 confirmed 抛 PLAN_CONFIRM_REQUIRED。状态
 *  读取复用日历域同键实现(键词汇同款,域无关)。 */
export async function assertPlanDeleteConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  const state = await getConfirmState(userId, requestId);
  if (state === null) {
    throw new ApiError(AI_ERROR.PLAN_CONFIRM_MISSING);
  }
  if (state !== CALENDAR_CONFIRM_CONFIRMED) {
    throw new ApiError(AI_ERROR.PLAN_CONFIRM_REQUIRED);
  }
}
