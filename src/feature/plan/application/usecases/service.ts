/**
 * 文件作用:计划域写/读路径 service(统一接口端点调用,Drizzle ORM 封装)。
 * 归属规则:日程与计划跨聚合只存引用,归属变更仅经收纳/移出两条通道;
 * 收纳拒绝换绑(已入他计划的日程不经过无计划态直接拒绝);删除计划只解除
 * 成员归属,日程条目零删除;无时间日程收纳时自动分配定序值为区段最大值加一。
 */
import { and, eq, isNull, max } from "drizzle-orm";

import { db } from "@/config/db";
import { API_ERROR, ApiError } from "@/config/error";
import { calendarEntry, plan } from "@/db/schema";
import { derivePlanRange, sortPlanEntries } from "@/feature/plan/domain/linear";
import type {
  PlanCreateInput,
  PlanEntriesView,
  PlanRenameInput,
  PlanView,
} from "@/feature/plan/validation";
import { timestampToDateTime } from "@/feature/calendar/validation";

/** 作用:新建计划并读回计划视图。 */
export async function createPlan(
  userId: string,
  input: PlanCreateInput,
): Promise<PlanView> {
  const rows = await db
    .insert(plan)
    .values({ userId, name: input.name })
    .returning({ id: plan.id, name: plan.name });
  const { id, name } = rows[0];
  return { id, name };
}

/** 作用:重命名计划;未命中或非本人按未找到(NOT_FOUND)归一。 */
export async function renamePlan(
  userId: string,
  planId: string,
  input: PlanRenameInput,
): Promise<void> {
  const rows = await db
    .update(plan)
    .set({ name: input.name, updatedAt: new Date() })
    .where(and(eq(plan.id, planId), eq(plan.userId, userId)))
    .returning({ id: plan.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 作用:读本人单个计划视图(删除工具目标规范名称取数);未命中或非本人
 *  按未找到(NOT_FOUND)归一。 */
export async function getPlan(
  userId: string,
  planId: string,
): Promise<PlanView> {
  const rows = await db
    .select({ id: plan.id, name: plan.name })
    .from(plan)
    .where(and(eq(plan.id, planId), eq(plan.userId, userId)));
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  return rows[0]!;
}

/** 作用:删除计划;事务内删计划行并将成员日程归属与定序值置空,条目零删除;
 *  未命中或非本人按未找到(NOT_FOUND)归一且无写副作用(AI 删除确认证据
 *  由 agent-service 删除工具经 AskUser 校验,AXY-67)。 */
export async function deletePlan(
  userId: string,
  planId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    const deleted = await tx
      .delete(plan)
      .where(and(eq(plan.id, planId), eq(plan.userId, userId)))
      .returning({ id: plan.id });
    if (deleted.length === 0) {
      throw new ApiError(API_ERROR.NOT_FOUND);
    }
    await tx
      .update(calendarEntry)
      .set({ planId: null, orderValue: null })
      .where(
        and(eq(calendarEntry.planId, planId), eq(calendarEntry.userId, userId)),
      )
      .returning({ id: calendarEntry.id });
  });
}

/** 作用:收纳本人无计划日程入计划;目标日程已属他计划抛输入无效
 *  (INVALID_INPUT)拒绝换绑;无时间日程自动分配定序值(区段最大值加一)。 */
export async function collectEntry(
  userId: string,
  planId: string,
  entryId: string,
): Promise<void> {
  const planRows = await db
    .select({ id: plan.id })
    .from(plan)
    .where(and(eq(plan.id, planId), eq(plan.userId, userId)))
    .limit(1);
  if (planRows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }

  const entryRows = await db
    .select({
      id: calendarEntry.id,
      planId: calendarEntry.planId,
      entryDate: calendarEntry.entryDate,
      startTime: calendarEntry.startTime,
    })
    .from(calendarEntry)
    .where(and(eq(calendarEntry.id, entryId), eq(calendarEntry.userId, userId)))
    .limit(1);
  const entry = entryRows[0];
  if (entry === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
  if (entry.planId !== null) {
    // 已入计划即拒绝换绑,不区分是否目标计划,避免暴露他计划归属信息
    throw new ApiError(API_ERROR.INVALID_INPUT);
  }

  let orderValue: number | null = null;
  if (entry.startTime === null) {
    // 无时间日程补序:定序值在计划内单调递增(区段为计划全部无时间日程),
    // 取区段最大值加一;同日先后与跨日先后由排序规则按日期先行保证
    const maxRows = await db
      .select({ max: max(calendarEntry.orderValue) })
      .from(calendarEntry)
      .where(
        and(
          eq(calendarEntry.userId, userId),
          eq(calendarEntry.planId, planId),
          isNull(calendarEntry.startTime),
        ),
      )
      .limit(1);
    orderValue = (maxRows[0]?.max ?? 0) + 1;
  }

  await db
    .update(calendarEntry)
    .set({ planId, orderValue })
    .where(and(eq(calendarEntry.id, entryId), eq(calendarEntry.userId, userId)))
    .returning({ id: calendarEntry.id });
}

/** 作用:将日程移出计划,仅置空归属与定序值,条目保留;成员条目不存在按
 *  未找到(NOT_FOUND)归一且无写副作用。 */
export async function removeEntry(
  userId: string,
  planId: string,
  entryId: string,
): Promise<void> {
  const rows = await db
    .update(calendarEntry)
    .set({ planId: null, orderValue: null })
    .where(
      and(
        eq(calendarEntry.id, entryId),
        eq(calendarEntry.userId, userId),
        eq(calendarEntry.planId, planId),
      ),
    )
    .returning({ id: calendarEntry.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 作用:读本人名下计划集合(仅属主,列表载荷不驮派生起止)。 */
export async function listPlans(userId: string): Promise<PlanView[]> {
  return db
    .select({ id: plan.id, name: plan.name })
    .from(plan)
    .where(eq(plan.userId, userId));
}

/** 作用:读计划线性视图载荷:计划头(含派生起止)与排序定型后的成员集合。 */
export async function listPlanEntries(
  userId: string,
  planId: string,
): Promise<PlanEntriesView> {
  const planRows = await db
    .select({ id: plan.id, name: plan.name })
    .from(plan)
    .where(and(eq(plan.id, planId), eq(plan.userId, userId)));
  const planRow = planRows[0];
  if (planRow === undefined) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }

  const rows = await db
    .select({
      id: calendarEntry.id,
      date: calendarEntry.entryDate,
      title: calendarEntry.title,
      content: calendarEntry.content,
      startTime: calendarEntry.startTime,
      endTime: calendarEntry.endTime,
      orderValue: calendarEntry.orderValue,
    })
    .from(calendarEntry)
    .where(
      and(eq(calendarEntry.planId, planId), eq(calendarEntry.userId, userId)),
    );

  const entries = sortPlanEntries(
    rows.map((row) => ({
      ...row,
      startTime:
        row.startTime === null ? null : timestampToDateTime(row.startTime),
      endTime: row.endTime === null ? null : timestampToDateTime(row.endTime),
    })),
  );
  return {
    plan: {
      id: planRow.id,
      name: planRow.name,
      range: derivePlanRange(entries),
    },
    entries,
  };
}
