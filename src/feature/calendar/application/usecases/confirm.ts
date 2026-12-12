/**
 * 日程 AI 删除确认 usecase(AC-3)设计骨架:创建段(条目校验 + requestId
 * 落 Redis TTL)、标记段(本人 + 状态校验)、状态读取与删除执行段的确认
 * 断言。确认标记落 Redis(ADR-0007 可过期数据;TTL 当轮有效,BR-4),
 * 键按用户隔离(越权防线);实现归 plan_and_implement 波次。
 */
import type { CalendarConfirmRequestView } from "@/feature/calendar/validation";

/** 确认标记 TTL(秒):「当轮有效」的时限承载,15 分钟(proposal 建议值,待确认项)。 */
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
  throw new Error("TODO(plan_and_implement):确认请求创建段未实现");
}

/** 标记段(S-03②):标记存在且属本人(否则 CALENDAR_CONFIRM_MISSING)
 *  → 值写 confirmed(重置 TTL);已终态重复标记幂等。 */
export async function markConfirmConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  throw new Error("TODO(plan_and_implement):确认标记段未实现");
}

/** 状态读取:裸读标记值(pending / confirmed / null=缺失或过期),供
 *  删除执行段断言与卡片失效态判定的服务端半边。 */
export async function getConfirmState(
  userId: string,
  requestId: string,
): Promise<string | null> {
  throw new Error("TODO(plan_and_implement):确认标记读取未实现");
}

/** 删除执行段断言(BR-3/BR-4,deleteEntry AI 通道调用):标记缺失抛
 *  CALENDAR_CONFIRM_MISSING;非 confirmed 抛 CALENDAR_CONFIRM_REQUIRED。 */
export async function assertDeleteConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  throw new Error("TODO(plan_and_implement):删除确认断言未实现");
}
