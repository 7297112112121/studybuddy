/**
 * 计划 AI 删除确认 usecase(AC-4,S-06①/S-14):创建段(计划校验 +
 * requestId 落 Redis TTL)、删除执行段断言(未经确认不删除,BR-5;标记
 * 缺失即失效,BR-6)。标记段复用既有 confirm-delete 链路(键词汇同款
 * `confirm-delete:{userId}:{requestId}`,域无关)。设计骨架——签名定型,
 * 实现归实现波次;DB 与 Redis 相邻依赖(对齐 calendar confirm usecase)。
 */
import type { PlanConfirmRequestView } from "@/feature/plan/validation";

/** 创建段(S-06①):计划存在且属本人校验(否则 NOT_FOUND)→ 生成
 *  requestId → 写 pending 标记(TTL 当轮有效)→ 回执卡片载荷
 *  { requestId, planId, planName }。 */
export async function createPlanConfirmRequest(
  userId: string,
  planId: string,
): Promise<PlanConfirmRequestView> {
  void userId;
  void planId;
  throw new Error("TODO(AXY-41): createPlanConfirmRequest 实现归实现波次");
}

/** 删除执行段断言(BR-5/BR-6,deletePlan AI 通道调用):标记缺失抛
 *  PLAN_CONFIRM_MISSING;非 confirmed 抛 PLAN_CONFIRM_REQUIRED。 */
export async function assertPlanDeleteConfirmed(
  userId: string,
  requestId: string,
): Promise<void> {
  void userId;
  void requestId;
  throw new Error("TODO(AXY-41): assertPlanDeleteConfirmed 实现归实现波次");
}
