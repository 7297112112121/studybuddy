/**
 * 投送域写路径服务(AXY-32 实现):
 * 创建/更新/启停:Next 规则真源写入;启停经风险确认(BR-3,确认语义在
 * 　前端弹窗,端点即确认后的动作)。
 * 级联:deleteDispatchRulesForAgent 挂 agent 删除链(BR-9)。
 * 注册与对账:syncOnSessionCreated(用户建会话时以其凭据经公开
 * 　/schedule/ REST 注册名下 schedule,S-4);reconcile(用户经鉴权请求
 * 　窗口内对账收敛,S-5/E-2 fail-closed)。调度注册经 schedule REST
 * 　转发(agent-client),禁止任何框架未公开用法(D-07)。
 */
import { and, eq, inArray } from "drizzle-orm";

import { db } from "@/config/db";
import { logger } from "@/config/logger";
import { ApiError } from "@/config/error";
import { dispatchRule, userScheduleSync, agentPublishState } from "@/db/schema";
import { DISPATCH_ERROR } from "@/feature/dispatch/error";
import {
  DISPATCH_TIMEZONE,
  scheduleSpecToCron,
} from "@/feature/dispatch/domain/dispatch-schedule";
import { getChatSessionModelConfig } from "@/feature/model-config/application/usecases/queries";
import {
  adminCreateSchedule,
  adminDeleteSchedule,
  adminListSchedules,
} from "@/share/ai/agent-client";
import type {
  DispatchRuleCreateInput,
  DispatchRuleUpdateInput,
  DispatchRuleView,
  DispatchScheduleSpec,
} from "@/feature/dispatch/validation";

/** 注册命名约定:`dispatch-<ruleId>`——对账孤儿认领的唯一依据,
    非本域命名的框架 schedule(用户自建)一律不碰。 */
const SCHEDULE_NAME_PREFIX = "dispatch-";

type ScheduleModelConfig = {
  providerType: string;
  credentialId: string;
  model: string;
};

/** 注册载荷构造(注册与对账补注册同源)。 */
function scheduleRegistrationPayload(
  rule: typeof dispatchRule.$inferSelect,
  modelConfig: ScheduleModelConfig,
) {
  return {
    name: `${SCHEDULE_NAME_PREFIX}${rule.id}`,
    description: rule.contentText,
    cronExpression: scheduleSpecToCron(rowToDispatchRuleView(rule).scheduleSpec),
    timezone: DISPATCH_TIMEZONE,
    agentId: rule.agentId,
    chatModelConfig: {
      type: modelConfig.providerType,
      credentialId: modelConfig.credentialId,
      model: modelConfig.model,
      modelClass: "",
      parameters: {},
    },
    enabled: true,
    stateful: false,
  };
}

/** 库行 → wire 视图投影(读路径 queries 同源复用)。 */
export function rowToDispatchRuleView(
  row: typeof dispatchRule.$inferSelect,
): DispatchRuleView {
  const spec: DispatchScheduleSpec = {
    mode: row.scheduleMode as DispatchScheduleSpec["mode"],
    ...(row.onceAt !== null ? { onceAt: row.onceAt.toISOString() } : {}),
    ...(row.time !== null ? { time: row.time } : {}),
    ...(row.weekday !== null ? { weekday: row.weekday } : {}),
    ...(row.dayOfMonth !== null ? { dayOfMonth: row.dayOfMonth } : {}),
  };
  return {
    id: row.id,
    agentId: row.agentId,
    scheduleSpec: spec,
    actionType: row.actionType as DispatchRuleView["actionType"],
    contentText: row.contentText,
    enabled: row.enabled,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** 创建定时投送规则;启用时规则呈启用态(AC-1)。 */
export async function createDispatchRule(
  input: DispatchRuleCreateInput,
  operatorId: string,
): Promise<{ id: string }> {
  // BR-2 配置面臂:agent 存在且已发布才可配置(缺行=未发布,AXY-31 语义)
  const publishRows = await db
    .select()
    .from(agentPublishState)
    .where(eq(agentPublishState.agentId, input.agentId));
  const publishRow = publishRows[0];
  if (publishRow === undefined || !publishRow.published) {
    throw new ApiError(DISPATCH_ERROR.AGENT_UNAVAILABLE);
  }
  const spec = input.scheduleSpec;
  const id = crypto.randomUUID();
  await db.insert(dispatchRule).values({
    id,
    agentId: input.agentId,
    scheduleMode: spec.mode,
    onceAt: spec.onceAt !== undefined ? new Date(spec.onceAt) : null,
    time: spec.time ?? null,
    weekday: spec.weekday ?? null,
    dayOfMonth: spec.dayOfMonth ?? null,
    actionType: input.actionType,
    contentText: input.contentText,
    enabled: input.enabled,
    creator: operatorId,
  });
  return { id };
}

/** 更新定时投送规则(部分更新语义)。 */
export async function updateDispatchRule(
  ruleId: string,
  input: DispatchRuleUpdateInput,
): Promise<DispatchRuleView> {
  const rows = await db
    .select()
    .from(dispatchRule)
    .where(eq(dispatchRule.id, ruleId));
  const row = rows[0];
  if (row === undefined) {
    throw new ApiError(DISPATCH_ERROR.RULE_MISSING);
  }
  const spec = input.scheduleSpec;
  const patch: Partial<typeof dispatchRule.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (input.actionType !== undefined) {
    patch.actionType = input.actionType;
  }
  if (input.contentText !== undefined) {
    patch.contentText = input.contentText;
  }
  if (spec !== undefined) {
    patch.scheduleMode = spec.mode;
    patch.onceAt = spec.onceAt !== undefined ? new Date(spec.onceAt) : null;
    patch.time = spec.time ?? null;
    patch.weekday = spec.weekday ?? null;
    patch.dayOfMonth = spec.dayOfMonth ?? null;
  }
  await db.update(dispatchRule).set(patch).where(eq(dispatchRule.id, ruleId));
  return rowToDispatchRuleView({ ...row, ...patch });
}

/** 启用/停用定时投送规则(BR-3:端点即确认后的动作)。 */
export async function setDispatchRuleEnabled(
  ruleId: string,
  enabled: boolean,
): Promise<void> {
  const rows = await db
    .select()
    .from(dispatchRule)
    .where(eq(dispatchRule.id, ruleId));
  if (rows.length === 0) {
    throw new ApiError(DISPATCH_ERROR.RULE_MISSING);
  }
  await db
    .update(dispatchRule)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(dispatchRule.id, ruleId));
}

/** 删除定时投送规则(单条管理操作,BR-9 之外的管理臂)。 */
export async function deleteDispatchRule(ruleId: string): Promise<void> {
  const rows = await db
    .select()
    .from(dispatchRule)
    .where(eq(dispatchRule.id, ruleId));
  if (rows.length === 0) {
    // 幂等删除:重复删除归一未找到(S-7)
    throw new ApiError(DISPATCH_ERROR.RULE_MISSING);
  }
  // 簿记行先行清理:规则行删除失败时簿记与规则保持一致态;框架侧残留
  // schedule 由 agent 删除级联或对账注销承载(无用户凭据,注销归对账)
  await db.delete(userScheduleSync).where(eq(userScheduleSync.ruleId, ruleId));
  await db.delete(dispatchRule).where(eq(dispatchRule.id, ruleId));
}

/** agent 删除链级联:清理其全部投送规则行与簿记行(BR-9)。 */
export async function deleteDispatchRulesForAgent(agentId: string): Promise<void> {
  const ruleRows = await db
    .select()
    .from(dispatchRule)
    .where(eq(dispatchRule.agentId, agentId));
  if (ruleRows.length > 0) {
    await db
      .delete(userScheduleSync)
      .where(
        inArray(
          userScheduleSync.ruleId,
          ruleRows.map((row) => row.id),
        ),
      );
  }
  await db.delete(dispatchRule).where(eq(dispatchRule.agentId, agentId));
}

/** 用户会话建立钩子(S-4):为该用户注册其名下启用规则的 schedule
 *  (公开 /schedule/ REST,用户自身凭据);失败留痕不阻断会话创建。 */
export async function syncOnSessionCreated(
  userId: string,
  agentId: string,
  cookie: string,
): Promise<void> {
  const ruleRows = await db
    .select()
    .from(dispatchRule)
    .where(
      and(eq(dispatchRule.agentId, agentId), eq(dispatchRule.enabled, true)),
    );
  if (ruleRows.length === 0) {
    return;
  }
  const syncRows = await db
    .select()
    .from(userScheduleSync)
    .where(eq(userScheduleSync.userId, userId));
  const syncedRuleIds = new Set(syncRows.map((row) => row.ruleId));
  const pendingRules = ruleRows.filter((row) => !syncedRuleIds.has(row.id));
  if (pendingRules.length === 0) {
    return;
  }
  // 执行配置装配:注册必需 chat_model_config,缺绑定无法生效——留痕返回,
  // 不阻断会话创建(E-1)
  const modelConfig = await getChatSessionModelConfig(agentId);
  if (modelConfig === null) {
    logger.warn({ userId, agentId }, "投送注册跳过:agent 模型绑定缺失");
    return;
  }
  for (const rule of pendingRules) {
    try {
      const payload = scheduleRegistrationPayload(rule, modelConfig);
      const cron = payload.cronExpression;
      if (cron === null) {
        // 防御臂:校验层已拦,折算失败跳过留痕
        logger.warn({ ruleId: rule.id }, "投送注册跳过:cron 折算失败");
        continue;
      }
      const created = await adminCreateSchedule(
        { ...payload, cronExpression: cron },
        cookie,
      );
      await db.insert(userScheduleSync).values({
        ruleId: rule.id,
        userId,
        scheduleId: created.scheduleId,
      });
    } catch (error) {
      // E-1:单规则注册失败留痕继续,不阻断会话创建
      logger.warn({ err: error, ruleId: rule.id, userId }, "投送开通注册失败");
    }
  }
}

/** 对账收敛(S-5/E-2):用户经鉴权请求窗口内,双向比对簿记态与框架
 *  schedule 注册态——簿记在而框架缺 → 补注册换新簿记;框架孤儿(簿记
 *  无行)按本域命名认领:规则已删/已停用 → 注销框架记录,规则启用中 →
 *  补簿记修复;非本域命名的 schedule 不碰。漂移 fail-closed 跳过留痕
 *  (TR-02)。 */
export async function reconcileDispatchSchedules(
  userId: string,
  cookie: string,
): Promise<void> {
  let syncRows: (typeof userScheduleSync.$inferSelect)[];
  try {
    syncRows = await db
      .select()
      .from(userScheduleSync)
      .where(eq(userScheduleSync.userId, userId));
    const framework = await adminListSchedules(cookie);
    const frameworkIds = new Set(framework.schedules.map((item) => item.id));
    const staleEntries = syncRows.filter(
      (row) => !frameworkIds.has(row.scheduleId),
    );
    for (const entry of staleEntries) {
      const ruleRows = await db
        .select()
        .from(dispatchRule)
        .where(
          and(
            eq(dispatchRule.id, entry.ruleId),
            eq(dispatchRule.enabled, true),
          ),
        );
      const rule = ruleRows[0];
      if (rule === undefined) {
        // 规则已删/已停用:簿记行失效,清行收敛
        await db
          .delete(userScheduleSync)
          .where(
            and(
              eq(userScheduleSync.ruleId, entry.ruleId),
              eq(userScheduleSync.userId, userId),
            ),
          );
        continue;
      }
      const modelConfig = await getChatSessionModelConfig(rule.agentId);
      if (modelConfig === null) {
        logger.warn({ ruleId: rule.id, userId }, "对账补注册跳过:装配缺失");
        continue;
      }
      const payload = scheduleRegistrationPayload(rule, modelConfig);
      const cron = payload.cronExpression;
      if (cron === null) {
        logger.warn({ ruleId: rule.id, userId }, "对账补注册跳过:装配缺失");
        continue;
      }
      const created = await adminCreateSchedule(
        { ...payload, cronExpression: cron },
        cookie,
      );
      // 簇换新:旧 scheduleId 已失联,簿记指向新记录
      await db
        .update(userScheduleSync)
        .set({ scheduleId: created.scheduleId, syncedAt: new Date() })
        .where(
          and(
            eq(userScheduleSync.ruleId, entry.ruleId),
            eq(userScheduleSync.userId, userId),
          ),
        );
    }
    // 框架孤儿(簿记无行):按本域命名认领后双向收敛
    const syncScheduleIds = new Set(syncRows.map((row) => row.scheduleId));
    const orphanItems = framework.schedules.filter(
      (item) => !syncScheduleIds.has(item.id),
    );
    for (const item of orphanItems) {
      const ruleId = item.name.startsWith(SCHEDULE_NAME_PREFIX)
        ? item.name.slice(SCHEDULE_NAME_PREFIX.length)
        : null;
      if (ruleId === null || ruleId === "") {
        // 非本域命名(用户自建 schedule):不认领不触碰,留痕
        logger.info({ scheduleId: item.id, userId }, "对账跳过非本域 schedule");
        continue;
      }
      const ruleRows = await db
        .select()
        .from(dispatchRule)
        .where(eq(dispatchRule.id, ruleId));
      const rule = ruleRows[0];
      if (rule === undefined || !rule.enabled) {
        // 规则已删/已停用:孤儿失去生效前提,注销框架记录(TR-02 收敛)
        await adminDeleteSchedule(item.id, cookie);
        continue;
      }
      // 规则启用中:注册成功但簿记落行失败的修复臂,补簿记收敛
      await db.insert(userScheduleSync).values({
        ruleId,
        userId,
        scheduleId: item.id,
      });
    }
  } catch (error) {
    // E-2 fail-closed:对账自身失败整体跳过留痕,不误触发不误删
    logger.warn({ err: error, userId }, "投送对账失败,本轮跳过");
  }
}
