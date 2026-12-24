/**
 * 观测域写侧 usecase:模型调用快照幂等写入与 30 天过期清理。
 */
import { and, eq, lt, sql } from "drizzle-orm";

import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { observabilityModelCall, observabilitySession } from "@/db/schema";
import {
  OBSERVABILITY_RETENTION_DAYS,
  type ModelCallSnapshot,
} from "@/feature/observability/validation";

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
let lastCleanupAttemptAt = 0;

/**
 * 惰性过期清理触发:写/读入口按小时节流触发一次,失败只留痕不阻断主流程。
 */
export function triggerObservabilityCleanup(): void {
  const now = Date.now();
  if (now - lastCleanupAttemptAt < CLEANUP_INTERVAL_MS) return;
  lastCleanupAttemptAt = now;
  void cleanupExpiredObservability(new Date(now)).catch((error) => {
    logger.error({ err: error }, "观测数据过期清理失败");
  });
}

/**
 * 幂等写入一条模型调用记录:同一 callId 重复上报不新增记录;首次记录
 * 创建观测会话,后续更新会话最近调用时间。
 */
export async function recordModelCall(
  snapshot: ModelCallSnapshot,
): Promise<void> {
  const startedAt = new Date(snapshot.startedAt);
  const completedAt =
    snapshot.completedAt === null ? null : new Date(snapshot.completedAt);

  await db.transaction(async (tx) => {
    const existing = await tx
      .select({ id: observabilityModelCall.id })
      .from(observabilityModelCall)
      .where(eq(observabilityModelCall.callId, snapshot.callId))
      .limit(1);
    if (existing.length > 0) {
      return;
    }

    const sessionScope = and(
      eq(observabilitySession.source, snapshot.source),
      eq(observabilitySession.sessionKey, snapshot.sessionKey),
    );
    let [sessionRow] = await tx
      .select()
      .from(observabilitySession)
      .where(sessionScope)
      .limit(1);
    if (sessionRow === undefined) {
      const [created] = await tx
        .insert(observabilitySession)
        .values({
          source: snapshot.source,
          sessionKey: snapshot.sessionKey,
          userId: snapshot.userId,
          agentId: snapshot.agentId,
          firstCallAt: startedAt,
          lastCallAt: startedAt,
        })
        .onConflictDoNothing()
        .returning();
      if (created !== undefined) {
        sessionRow = created;
      } else {
        [sessionRow] = await tx
          .select()
          .from(observabilitySession)
          .where(sessionScope)
          .limit(1);
      }
    }
    if (sessionRow === undefined) {
      throw new Error("观测会话形成失败");
    }

    const [sequenceRow] = await tx
      .select({
        maxSequence: sql<
          number | null
        >`max(${observabilityModelCall.sequence})`,
      })
      .from(observabilityModelCall)
      .where(eq(observabilityModelCall.sessionId, sessionRow.id));
    const sequence = Number(sequenceRow?.maxSequence ?? 0) + 1;

    const inserted = await tx
      .insert(observabilityModelCall)
      .values({
        callId: snapshot.callId,
        sessionId: sessionRow.id,
        sequence,
        model: snapshot.model,
        inputTokens: snapshot.inputTokens,
        outputTokens: snapshot.outputTokens,
        status: snapshot.status,
        missingParts: snapshot.missingParts,
        input: snapshot.input,
        output: snapshot.output,
        startedAt,
        completedAt,
      })
      .onConflictDoNothing()
      .returning({ id: observabilityModelCall.id });
    if (inserted.length === 0) {
      return;
    }

    const lastCallAt =
      startedAt > sessionRow.lastCallAt ? startedAt : sessionRow.lastCallAt;
    await tx
      .update(observabilitySession)
      .set({ lastCallAt })
      .where(eq(observabilitySession.id, sessionRow.id));
  });
  triggerObservabilityCleanup();
}

/**
 * 清理超过 30 天的观测会话与模型调用记录;幂等、可重复执行,返回清理的
 * 模型调用记录条数。
 */
export async function cleanupExpiredObservability(
  now: Date = new Date(),
): Promise<number> {
  const cutoff = new Date(
    now.getTime() - OBSERVABILITY_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  );
  return db.transaction(async (tx) => {
    const removedCalls = await tx
      .delete(observabilityModelCall)
      .where(lt(observabilityModelCall.createdAt, cutoff))
      .returning({ id: observabilityModelCall.id });
    await tx
      .delete(observabilitySession)
      .where(lt(observabilitySession.lastCallAt, cutoff));
    return removedCalls.length;
  });
}
