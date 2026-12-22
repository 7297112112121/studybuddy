/**
 * AXY-59 观测域真实落库接口测试：幂等写入、会话聚合、查询排序与
 * 30 天过期清理；直接调用 usecase 与真实 PG。
 */
import { afterAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import { db } from "@/config/db";
import { observabilityModelCall, observabilitySession } from "@/db/schema";
import {
  cleanupExpiredObservability,
  recordModelCall,
} from "@/feature/observability/application/usecases/service";
import { getObservabilitySessionCalls } from "@/feature/observability/application/usecases/queries";
import type { ModelCallSnapshot } from "@/feature/observability/validation";

function snapshotOf(
  sessionKey: string,
  overrides: Partial<ModelCallSnapshot> = {},
): ModelCallSnapshot {
  return {
    callId: randomUUID(),
    source: "chat",
    sessionKey,
    userId: "user-observability-test",
    agentId: "agent-1",
    model: "deepseek-chat",
    startedAt: "2026-12-22T10:00:00.000Z",
    completedAt: "2026-12-22T10:00:03.000Z",
    status: "complete",
    missingParts: [],
    input: {
      messages: [
        {
          role: "system",
          blocks: [{ type: "text", text: "系统设定" }],
        },
      ],
      toolDefinitions: [],
    },
    output: {
      blocks: [{ type: "text", text: "模型输出" }],
      finishReason: "completed",
    },
    ...overrides,
  };
}

afterAll(async () => {
  await db.$client.end();
});

describe("观测域真实落库链路", () => {
  it("同一调用标识重复上报幂等且同会话后续调用序号递增", async () => {
    const sessionKey = `obs-session-${randomUUID()}`;
    const first = snapshotOf(sessionKey);

    await recordModelCall(first);
    await recordModelCall(first);
    const second = snapshotOf(sessionKey, {
      startedAt: "2026-12-22T10:01:00.000Z",
      completedAt: "2026-12-22T10:01:02.000Z",
    });
    await recordModelCall(second);

    const [sessionRow] = await db
      .select()
      .from(observabilitySession)
      .where(
        and(
          eq(observabilitySession.source, "chat"),
          eq(observabilitySession.sessionKey, sessionKey),
        ),
      );
    expect(sessionRow).toBeDefined();
    const callRows = await db
      .select()
      .from(observabilityModelCall)
      .where(eq(observabilityModelCall.sessionId, sessionRow.id));
    expect(callRows).toHaveLength(2);

    const view = await getObservabilitySessionCalls(sessionRow.id);
    expect(view.calls.map((call) => call.sequence)).toEqual([1, 2]);
    expect(view.session.lastCallAt).toBe("2026-12-22T10:01:00.000Z");
  });

  it("30 天过期清理移除超期记录并保留期内记录", async () => {
    const now = new Date("2026-12-22T12:00:00.000Z");
    const oldAt = new Date("2026-11-01T00:00:00.000Z");
    const recentAt = new Date("2026-12-10T00:00:00.000Z");

    const oldSessionId = randomUUID();
    const recentSessionId = randomUUID();
    await db.insert(observabilitySession).values([
      {
        id: oldSessionId,
        source: "memory",
        sessionKey: `obs-old-${randomUUID()}`,
        userId: "user-old",
        agentId: null,
        firstCallAt: oldAt,
        lastCallAt: oldAt,
        createdAt: oldAt,
      },
      {
        id: recentSessionId,
        source: "memory",
        sessionKey: `obs-recent-${randomUUID()}`,
        userId: "user-recent",
        agentId: null,
        firstCallAt: recentAt,
        lastCallAt: recentAt,
        createdAt: recentAt,
      },
    ]);
    const oldCallId = randomUUID();
    const recentCallId = randomUUID();
    await db.insert(observabilityModelCall).values([
      {
        callId: oldCallId,
        sessionId: oldSessionId,
        sequence: 1,
        model: "deepseek-chat",
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: oldAt,
        completedAt: oldAt,
        createdAt: oldAt,
      },
      {
        callId: recentCallId,
        sessionId: recentSessionId,
        sequence: 1,
        model: "deepseek-chat",
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: recentAt,
        completedAt: recentAt,
        createdAt: recentAt,
      },
    ]);

    const removed = await cleanupExpiredObservability(now);
    expect(removed).toBeGreaterThanOrEqual(1);

    const oldRows = await db
      .select()
      .from(observabilityModelCall)
      .where(eq(observabilityModelCall.callId, oldCallId));
    expect(oldRows).toHaveLength(0);
    const recentRows = await db
      .select()
      .from(observabilityModelCall)
      .where(eq(observabilityModelCall.callId, recentCallId));
    expect(recentRows).toHaveLength(1);
  });
});
