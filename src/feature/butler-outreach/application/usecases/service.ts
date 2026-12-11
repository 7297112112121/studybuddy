/**
 * 管家触达域编排服务(AXY-30):触发编排(proposal 3.1–3.3 场景)、未读
 * 判定、已读标记。业务分支以 action 枚举承载(BR-08 前端对结果全静默);
 * 判定失败保守跳过(E-3);意外异常上抛归统一契约切面兜底。
 */
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import { logger } from "@/config/logger";
import {
  findButlerOutreach,
  saveButlerOutreachDelivery,
  saveButlerOutreachRead,
} from "@/feature/butler-outreach/application/usecases/queries";
import type {
  ButlerOutreachResult,
  ButlerOutreachUnread,
} from "@/feature/butler-outreach/validation";
import {
  chatCreateSession,
  listSessionMessages,
  listSessions,
} from "@/share/ai/agent-client";
import {
  deliverButlerHint,
  fetchButlerState,
  type ButlerState,
} from "@/share/ai/agent-internal-client";

// 限频周期锚(C-03 裁决):自然周=周一 00:00 起,Asia/Shanghai(+08:00
// 无夏令时,UTC 偏移可直算)。
const OUTREACH_TZ_OFFSET_MS = 8 * 60 * 60 * 1000;

// 补投核对取消息页大小:投递后管家开口与否只需最近一页
const REDELIVERY_CHECK_LIMIT = 10;

/** 当前自然周起点(周一 00:00 Asia/Shanghai 折 UTC)。 */
function currentWeekStartUtc(now: Date): Date {
  const shanghai = new Date(now.getTime() + OUTREACH_TZ_OFFSET_MS);
  const offsetDays = (shanghai.getUTCDay() + 6) % 7;
  const startShanghaiMs = Date.UTC(
    shanghai.getUTCFullYear(),
    shanghai.getUTCMonth(),
    shanghai.getUTCDate() - offsetDays,
  );
  return new Date(startShanghaiMs - OUTREACH_TZ_OFFSET_MS);
}

/** 本自然周内是否已投递(限频判定 BR-02)。 */
function deliveredThisWeek(lastDeliveredAt: Date | null, now: Date): boolean {
  if (lastDeliveredAt === null) return false;
  return lastDeliveredAt >= currentWeekStartUtc(now);
}

/** 懒建常驻会话:取最近会话,无会话经管家绑定模型配置创建(D-07);
    失败归一 { ok:false }(E-2,不中断主流程)。 */
async function resolveButlerSession(
  agentId: string,
  cookie: string,
): Promise<{ ok: true; sessionId: string } | { ok: false }> {
  try {
    const sessions = await listSessions(agentId, cookie);
    const recent = sessions[0];
    if (recent !== undefined) {
      return { ok: true, sessionId: recent.id };
    }
    const modelConfig = await getChatSessionModelConfig(agentId);
    if (modelConfig === null) {
      logger.warn({ agentId }, "管家未绑定模型配置,懒建终止(E-2)");
      return { ok: false };
    }
    const created = await chatCreateSession(
      agentId,
      {
        providerType: modelConfig.providerType,
        credentialId: modelConfig.credentialId,
        model: modelConfig.model,
      },
      cookie,
    );
    return { ok: true, sessionId: created.id };
  } catch (error) {
    logger.error({ err: error, agentId }, "管家会话懒建失败(E-2)");
    return { ok: false };
  }
}

/**
 * 触发编排:判定查询(失败=E-3)→ 管家缺位=failed → 发布检查(E-4)→
 * 已创建吸收态(S-4)→ 周界限频与补投核对(C-04)→ 懒建 → 投递
 * (E-1)→ 写触达记录。业务分支恒返回 action。
 */
export async function triggerButlerOutreach(
  userId: string,
  cookie: string,
): Promise<ButlerOutreachResult> {
  let state: ButlerState;
  try {
    state = await fetchButlerState(userId);
  } catch (error) {
    logger.warn({ err: error, userId }, "管家判定查询失败,保守跳过(E-3)");
    return { action: "skipped_query_failed" };
  }
  if (state.agentId === null) {
    logger.warn({ userId }, "管家未装配,触达终止");
    return { action: "failed" };
  }

  const publishStates = await listAgentPublishStates();
  const publishRow = publishStates.find((row) => row.agentId === state.agentId);
  if (publishRow !== undefined && !publishRow.published) {
    logger.info({ userId }, "管家未发布,触达跳过(E-4)");
    return { action: "skipped_unpublished" };
  }
  if (state.userHasAgent) {
    return { action: "skipped_completed" };
  }

  const record = await findButlerOutreach(userId);
  const now = new Date();
  const isRedelivery = deliveredThisWeek(record?.lastDeliveredAt ?? null, now);

  const session = await resolveButlerSession(state.agentId, cookie);
  if (!session.ok) {
    return { action: "failed" };
  }

  if (isRedelivery) {
    // 补投核对(C-04 裁决):投递后有管家消息即视为已开口,不补投
    const messages = await listSessionMessages(
      state.agentId,
      session.sessionId,
      cookie,
      { limit: REDELIVERY_CHECK_LIMIT },
    );
    const lastDeliveredAt = record?.lastDeliveredAt ?? null;
    const butlerSpoke = messages.some(
      (message) =>
        message.role === "assistant" &&
        message.createdAt !== undefined &&
        lastDeliveredAt !== null &&
        new Date(message.createdAt) > lastDeliveredAt,
    );
    if (butlerSpoke) {
      return { action: "skipped_rate_limited" };
    }
    logger.info({ userId }, "周内已投但管家未开口,补投一次(S-5)");
  }

  try {
    await deliverButlerHint({
      userId,
      sessionId: session.sessionId,
      agentId: state.agentId,
    });
  } catch (error) {
    logger.error({ err: error, userId }, "管家触达投递失败(E-1)");
    return { action: "failed" };
  }
  await saveButlerOutreachDelivery(userId, now);
  return { action: isRedelivery ? "redelivered" : "delivered" };
}

/**
 * 未读判定:hasUnread = lastDeliveredAt 非空且(lastReadAt 为空或
 * lastDeliveredAt > lastReadAt);agentId 随管家定位返回(定位失败为
 * null,语义=无管家可呈现)。
 */
export async function getButlerOutreachUnread(
  userId: string,
): Promise<ButlerOutreachUnread> {
  let agentId: string | null = null;
  try {
    agentId = (await fetchButlerState(userId)).agentId;
  } catch (error) {
    logger.warn({ err: error, userId }, "管家定位失败,未读查询按无管家处理");
    agentId = null;
  }
  const record = await findButlerOutreach(userId);
  const lastDeliveredAt = record?.lastDeliveredAt ?? null;
  const lastReadAt = record?.lastReadAt ?? null;
  const hasUnread =
    lastDeliveredAt !== null &&
    (lastReadAt === null || lastDeliveredAt > lastReadAt);
  return { hasUnread, agentId };
}

/** 已读标记:点开管家会话即写 lastReadAt。 */
export async function markButlerOutreachRead(userId: string): Promise<void> {
  await saveButlerOutreachRead(userId);
}
