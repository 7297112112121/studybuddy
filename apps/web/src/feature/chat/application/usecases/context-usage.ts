/**
 * 会话上下文用量读写真源(BR-5/BR-7):写链逐调用增量累计落库(会话
 * 单行,读改写;会话回合串行,无并发写),读链供历史拉取恢复;读均以
 * userId 过滤(BR-8 非属主查不到)。
 */
import { and, eq } from "drizzle-orm";

import { db } from "@/config/db";
import { chatContextUsage } from "@/db/schema";
import {
  applyModelCallUsage,
  type ChatModelCallUsage,
} from "@/feature/chat/domain/context-usage";

/** 逐调用增量累计落库,回累计后的 usedTokens。 */
export async function recordChatModelCallUsage(
  userId: string,
  agentId: string,
  sessionId: string,
  call: ChatModelCallUsage,
): Promise<number> {
  const [row] = await db
    .select()
    .from(chatContextUsage)
    .where(
      and(
        eq(chatContextUsage.agentId, agentId),
        eq(chatContextUsage.sessionId, sessionId),
      ),
    )
    .limit(1);
  const next = applyModelCallUsage(
    {
      usedTokens: row?.usedTokens ?? 0,
      lastChatInputTokens: row?.lastChatInputTokens ?? null,
    },
    call,
  );
  if (row === undefined) {
    await db.insert(chatContextUsage).values({
      agentId,
      sessionId,
      userId,
      usedTokens: next.usedTokens,
      lastChatInputTokens: next.lastChatInputTokens,
      updatedAt: new Date(),
    });
  } else {
    await db
      .update(chatContextUsage)
      .set({
        usedTokens: next.usedTokens,
        lastChatInputTokens: next.lastChatInputTokens,
        updatedAt: new Date(),
      })
      .where(eq(chatContextUsage.id, row.id));
  }
  return next.usedTokens;
}

/** 会话累计消耗读(未落过库回 null);仅会话属主可见(BR-8)。 */
export async function getChatContextUsage(
  userId: string,
  agentId: string,
  sessionId: string,
): Promise<number | null> {
  const [row] = await db
    .select({ usedTokens: chatContextUsage.usedTokens })
    .from(chatContextUsage)
    .where(
      and(
        eq(chatContextUsage.userId, userId),
        eq(chatContextUsage.agentId, agentId),
        eq(chatContextUsage.sessionId, sessionId),
      ),
    )
    .limit(1);
  return row?.usedTokens ?? null;
}
