/**
 * AXY-59 观测域真实落库接口测试：幂等写入、会话聚合、查询排序与
 * 30 天过期清理；直接调用 usecase 与真实 PG。
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import { db } from "@/config/db";
import { observabilityModelCall, observabilitySession } from "@/db/schema";
import {
  cleanupExpiredObservability,
  recordModelCall,
} from "@/feature/observability/application/usecases/service";
import {
  getObservabilitySessionCalls,
  getObservabilityUsageSummary,
} from "@/feature/observability/application/usecases/queries";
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
    inputTokens: 120,
    outputTokens: 80,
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

beforeEach(async () => {
  await db.delete(observabilityModelCall);
  await db.delete(observabilitySession);
});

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
      inputTokens: null,
      outputTokens: null,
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
    expect(view.calls[0]).toMatchObject({
      inputTokens: 120,
      outputTokens: 80,
    });
    expect(view.calls[1]).toMatchObject({
      inputTokens: null,
      outputTokens: null,
      status: "complete",
    });
    expect(view.session.lastCallAt).toBe("2026-12-22T10:01:00.000Z");

    const summary = await getObservabilityUsageSummary();
    expect(summary.bySource.find((row) => row.source === "chat")).toEqual({
      source: "chat",
      inputTokens: 120,
      outputTokens: 80,
      totalTokens: 200,
      countedCalls: 1,
      uncountedCalls: 1,
    });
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

  it("用量汇总按来源与模型聚合有效调用并排除超期与未提供记录", async () => {
    const now = new Date();
    const recentAt = new Date(now.getTime() - 60 * 60 * 1000);
    const oldAt = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);

    const chatSessionId = randomUUID();
    const gradingSessionId = randomUUID();
    const oldSessionId = randomUUID();
    await db.insert(observabilitySession).values([
      {
        id: chatSessionId,
        source: "chat",
        sessionKey: `obs-usage-chat-${randomUUID()}`,
        userId: "user-usage-chat",
        agentId: "agent-1",
        firstCallAt: recentAt,
        lastCallAt: recentAt,
        createdAt: recentAt,
      },
      {
        id: gradingSessionId,
        source: "grading",
        sessionKey: `obs-usage-grading-${randomUUID()}`,
        userId: "user-usage-grading",
        agentId: null,
        firstCallAt: recentAt,
        lastCallAt: recentAt,
        createdAt: recentAt,
      },
      {
        id: oldSessionId,
        source: "memory",
        sessionKey: `obs-usage-old-${randomUUID()}`,
        userId: "user-usage-old",
        agentId: null,
        firstCallAt: oldAt,
        lastCallAt: oldAt,
        createdAt: oldAt,
      },
    ]);
    await db.insert(observabilityModelCall).values([
      {
        callId: randomUUID(),
        sessionId: chatSessionId,
        sequence: 1,
        model: "deepseek-chat",
        inputTokens: 120,
        outputTokens: 80,
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: recentAt,
        completedAt: recentAt,
        createdAt: recentAt,
      },
      {
        callId: randomUUID(),
        sessionId: chatSessionId,
        sequence: 2,
        model: "deepseek-chat",
        inputTokens: null,
        outputTokens: null,
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: recentAt,
        completedAt: recentAt,
        createdAt: recentAt,
      },
      {
        callId: randomUUID(),
        sessionId: chatSessionId,
        sequence: 3,
        model: "deepseek-reasoner",
        inputTokens: 40,
        outputTokens: 20,
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: recentAt,
        completedAt: recentAt,
        createdAt: recentAt,
      },
      {
        callId: randomUUID(),
        sessionId: chatSessionId,
        sequence: 4,
        model: "deepseek-reasoner",
        inputTokens: 50,
        outputTokens: null,
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: recentAt,
        completedAt: recentAt,
        createdAt: recentAt,
      },
      {
        callId: randomUUID(),
        sessionId: gradingSessionId,
        sequence: 1,
        model: "deepseek-chat",
        inputTokens: 10,
        outputTokens: 5,
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: recentAt,
        completedAt: recentAt,
        createdAt: recentAt,
      },
      {
        callId: randomUUID(),
        sessionId: oldSessionId,
        sequence: 1,
        model: "old-model",
        inputTokens: 999,
        outputTokens: 999,
        status: "complete",
        missingParts: [],
        input: { messages: [], toolDefinitions: [] },
        output: { blocks: [], finishReason: "completed" },
        startedAt: oldAt,
        completedAt: oldAt,
        createdAt: oldAt,
      },
    ]);

    const summary = await getObservabilityUsageSummary();

    expect(summary).toEqual({
      bySource: [
        {
          source: "chat",
          inputTokens: 160,
          outputTokens: 100,
          totalTokens: 260,
          countedCalls: 2,
          uncountedCalls: 2,
        },
        {
          source: "grading",
          inputTokens: 10,
          outputTokens: 5,
          totalTokens: 15,
          countedCalls: 1,
          uncountedCalls: 0,
        },
        {
          source: "memory",
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 0,
          countedCalls: 0,
          uncountedCalls: 0,
        },
      ],
      byModel: [
        {
          model: "deepseek-chat",
          inputTokens: 130,
          outputTokens: 85,
          totalTokens: 215,
          countedCalls: 2,
          uncountedCalls: 1,
        },
        {
          model: "deepseek-reasoner",
          inputTokens: 40,
          outputTokens: 20,
          totalTokens: 60,
          countedCalls: 1,
          uncountedCalls: 1,
        },
      ],
    });
  });
});
