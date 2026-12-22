/**
 * 观测域读侧 usecase:管理员全局会话列表与指定会话模型调用记录查询。
 */
import { asc, desc, eq, gte, sql } from "drizzle-orm";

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
  ObservabilityUsageSummary,
} from "@/feature/observability/validation";
import {
  OBSERVABILITY_RETENTION_DAYS,
  OBSERVABILITY_SOURCES,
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
    inputTokens: row.inputTokens ?? null,
    outputTokens: row.outputTokens ?? null,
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

const countedUsageCondition = sql`${observabilityModelCall.inputTokens} is not null and ${observabilityModelCall.outputTokens} is not null`;
const uncountedUsageCondition = sql`${observabilityModelCall.inputTokens} is null or ${observabilityModelCall.outputTokens} is null`;

const usageSummaryColumns = {
  inputTokens:
    sql<number>`coalesce(sum(${observabilityModelCall.inputTokens}) filter (where ${countedUsageCondition}), 0)`.mapWith(
      Number,
    ),
  outputTokens:
    sql<number>`coalesce(sum(${observabilityModelCall.outputTokens}) filter (where ${countedUsageCondition}), 0)`.mapWith(
      Number,
    ),
  countedCalls:
    sql<number>`count(*) filter (where ${countedUsageCondition})`.mapWith(
      Number,
    ),
  uncountedCalls:
    sql<number>`count(*) filter (where ${uncountedUsageCondition})`.mapWith(
      Number,
    ),
};

type UsageSummaryRow = {
  inputTokens: number;
  outputTokens: number;
  countedCalls: number;
  uncountedCalls: number;
};

function toUsageMetrics(row: UsageSummaryRow | undefined) {
  const inputTokens = Number(row?.inputTokens ?? 0);
  const outputTokens = Number(row?.outputTokens ?? 0);
  return {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    countedCalls: Number(row?.countedCalls ?? 0),
    uncountedCalls: Number(row?.uncountedCalls ?? 0),
  };
}

/**
 * 管理员只读查询:当前 30 天留存范围内按来源、按模型两组用量汇总
 * (输出契约见 validation.ts)。
 */
export async function getObservabilityUsageSummary(): Promise<ObservabilityUsageSummary> {
  triggerObservabilityCleanup();
  const cutoff = new Date(
    Date.now() - OBSERVABILITY_RETENTION_DAYS * 24 * 60 * 60 * 1000,
  );
  const bySourceRows = await db
    .select({
      source: observabilitySession.source,
      ...usageSummaryColumns,
    })
    .from(observabilityModelCall)
    .innerJoin(
      observabilitySession,
      eq(observabilityModelCall.sessionId, observabilitySession.id),
    )
    .where(gte(observabilityModelCall.createdAt, cutoff))
    .groupBy(observabilitySession.source);
  const bySourceMap = new Map(
    bySourceRows.map((row) => [row.source, row] as const),
  );
  const bySource = OBSERVABILITY_SOURCES.map((source) => ({
    source,
    ...toUsageMetrics(bySourceMap.get(source)),
  }));

  const byModelRows = await db
    .select({
      model: observabilityModelCall.model,
      ...usageSummaryColumns,
    })
    .from(observabilityModelCall)
    .where(gte(observabilityModelCall.createdAt, cutoff))
    .groupBy(observabilityModelCall.model);
  const byModel = byModelRows
    .map((row) => ({
      model: row.model,
      ...toUsageMetrics(row),
    }))
    .sort((a, b) => (a.model < b.model ? -1 : a.model > b.model ? 1 : 0));

  return { bySource, byModel };
}
