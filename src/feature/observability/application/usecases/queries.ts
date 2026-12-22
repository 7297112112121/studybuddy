/**
 * 观测域读侧 usecase:管理员全局会话列表与指定会话模型调用记录查询。
 */
import { asc, desc, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import {
  observabilityModelCall,
  observabilitySession,
  user,
} from "@/db/schema";
import type {
  ModelCallRecordView,
  ObservabilitySessionCallsView,
  ObservabilitySessionView,
} from "@/feature/observability/validation";
import { triggerObservabilityCleanup } from "@/feature/observability/application/usecases/service";

function toIso(value: Date): string {
  return value.toISOString();
}

/** 管理员只读查询:全部用户的观测会话,按最近调用时间倒序。 */
export async function listObservabilitySessions(): Promise<
  ObservabilitySessionView[]
> {
  triggerObservabilityCleanup();
  const rows = await db
    .select({
      id: observabilitySession.id,
      source: observabilitySession.source,
      userId: observabilitySession.userId,
      userName: user.name,
      agentId: observabilitySession.agentId,
      lastCallAt: observabilitySession.lastCallAt,
    })
    .from(observabilitySession)
    .leftJoin(user, eq(user.id, observabilitySession.userId))
    .orderBy(desc(observabilitySession.lastCallAt));
  return rows.map((row) => ({
    id: row.id,
    source: row.source as ObservabilitySessionView["source"],
    userId: row.userId,
    userName: row.userName ?? null,
    agentId: row.agentId ?? null,
    lastCallAt: toIso(row.lastCallAt),
  }));
}

/** 管理员只读查询:指定会话的会话摘要与按序号升序的模型调用记录。 */
export async function getObservabilitySessionCalls(
  sessionId: string,
): Promise<ObservabilitySessionCallsView> {
  triggerObservabilityCleanup();
  const [sessionRow] = await db
    .select({
      id: observabilitySession.id,
      source: observabilitySession.source,
      userId: observabilitySession.userId,
      userName: user.name,
      agentId: observabilitySession.agentId,
      lastCallAt: observabilitySession.lastCallAt,
    })
    .from(observabilitySession)
    .leftJoin(user, eq(user.id, observabilitySession.userId))
    .where(eq(observabilitySession.id, sessionId))
    .limit(1);
  if (sessionRow === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }

  const callRows = await db
    .select()
    .from(observabilityModelCall)
    .where(eq(observabilityModelCall.sessionId, sessionId))
    .orderBy(asc(observabilityModelCall.sequence));
  const calls: ModelCallRecordView[] = callRows.map((row) => ({
    id: row.id,
    callId: row.callId,
    sequence: row.sequence,
    model: row.model,
    status: row.status as ModelCallRecordView["status"],
    missingParts: row.missingParts as ModelCallRecordView["missingParts"],
    startedAt: toIso(row.startedAt),
    completedAt: row.completedAt === null ? null : toIso(row.completedAt),
    input: row.input ?? null,
    output: row.output ?? null,
  }));
  return {
    session: {
      id: sessionRow.id,
      source: sessionRow.source as ObservabilitySessionView["source"],
      userId: sessionRow.userId,
      userName: sessionRow.userName ?? null,
      agentId: sessionRow.agentId ?? null,
      lastCallAt: toIso(sessionRow.lastCallAt),
    },
    calls,
  };
}
