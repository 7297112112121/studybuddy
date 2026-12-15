/**
 * 文件作用:课堂代码 AI 删除两段式确认用例(AXY-39,机制对齐计划域
 * confirm.ts):创建段生成 requestId 落 Redis TTL 当轮有效(BR-6);执行段
 * 确认标记校验归 service.deleteClassroomCode(BR-5)。确认标记落 Redis
 * (ADR-0007 可过期数据;TTL 当轮有效,BR-6),键按用户隔离(越权防线)。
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
import { classroomCode } from "@/db/schema";

import {
  CALENDAR_CONFIRM_CONFIRMED,
  CALENDAR_CONFIRM_PENDING,
  CALENDAR_CONFIRM_TTL_SECONDS,
  confirmDeleteKey,
  getConfirmState,
} from "@/feature/calendar/application/usecases/confirm";

import type { ClassroomConfirmRequestView } from "@/feature/classroom/validation";

/** 创建段(S-5 发起段):代码存在且属本人校验(否则 NOT_FOUND)→ 生成
 *  requestId → 写 pending 标记(TTL 当轮有效)→ 回执卡片载荷
 *  { requestId, codeId, codeName }。 */
export async function createClassroomConfirmRequest(
  userId: string,
  codeId: string,
): Promise<ClassroomConfirmRequestView> {
  const rows = await db
    .select({ id: classroomCode.id, name: classroomCode.name })
    .from(classroomCode)
    .where(and(eq(classroomCode.id, codeId), eq(classroomCode.userId, userId)));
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
  return { requestId, codeId, codeName: rows[0]!.name };
}

/** 删除执行段断言(BR-5/BR-6,deleteClassroomCode AI 通道调用):标记
 *  缺失抛 CLASSROOM_CONFIRM_MISSING;非 confirmed 抛
 *  CLASSROOM_CONFIRM_REQUIRED。状态读取复用日历域同键实现(键词汇
 *  同款,域无关)。 */
export async function assertClassroomDeleteConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  const state = await getConfirmState(userId, requestId);
  if (state === null) {
    throw new ApiError(AI_ERROR.CLASSROOM_CONFIRM_MISSING);
  }
  if (state !== CALENDAR_CONFIRM_CONFIRMED) {
    throw new ApiError(AI_ERROR.CLASSROOM_CONFIRM_REQUIRED);
  }
}
