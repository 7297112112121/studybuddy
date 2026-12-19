/**
 * 文件作用:日历条目写路径 service(统一接口端点调用,Drizzle ORM 封装)。
 * 视图导航日期数学在 src/feature/calendar/domain/(month/week/grid/selectors)。
 */
import { and, eq } from "drizzle-orm";

import { API_ERROR, ApiError } from "@/config/error";
import { db } from "@/config/db";
import { calendarEntry } from "@/db/schema";

import { assertDeleteConfirmed } from "@/feature/calendar/application/usecases/confirm";
import {
  dateOfDateTime,
  dateTimeToTimestamp,
  timestampToDateTime,
  type CalendarEntryCreateInput,
  type CalendarEntryUpdateInput,
  type CalendarEntryView,
} from "@/feature/calendar/validation";

/** 作用:单行 INSERT 写入一条日历条目并读回条目视图(AI 创建工具需
 *  entryId 组装变更事件;页面通道不消费该载荷);DB 异常向上抛,由端点
 *  归一流归一。计划内新建经可选 planId/orderValue 直接落归属与定序。 */
export async function createEntry(
  userId: string,
  input: CalendarEntryCreateInput,
): Promise<CalendarEntryView> {
  const rows = await db
    .insert(calendarEntry)
    .values({
      userId,
      entryDate: entryDateOf(input),
      title: input.title,
      content: input.content,
      startTime:
        input.startTime === null ? null : dateTimeToTimestamp(input.startTime),
      endTime:
        input.endTime === null ? null : dateTimeToTimestamp(input.endTime),
      planId: input.planId,
      orderValue: input.orderValue,
    })
    .returning({
      id: calendarEntry.id,
      date: calendarEntry.entryDate,
      title: calendarEntry.title,
      content: calendarEntry.content,
      startTime: calendarEntry.startTime,
      endTime: calendarEntry.endTime,
    });
  const row = rows[0];
  return {
    id: row.id,
    date: row.date,
    title: row.title,
    content: row.content,
    startTime:
      row.startTime === null ? null : timestampToDateTime(row.startTime),
    endTime: row.endTime === null ? null : timestampToDateTime(row.endTime),
  };
}

/** 单行 UPDATE,条件为 id 与 user_id 同时匹配;条目不存在或不属于该用户时抛未找到(NOT_FOUND)。
 *  更新通道仅承载条目自身字段与定序值,不承载归属换绑(归属变更唯一经收纳/移出端点)。 */
export async function updateEntry(
  userId: string,
  entryId: string,
  input: CalendarEntryUpdateInput,
): Promise<void> {
  const rows = await db
    .update(calendarEntry)
    .set({
      entryDate: entryDateOf(input),
      title: input.title,
      content: input.content,
      startTime:
        input.startTime === null ? null : dateTimeToTimestamp(input.startTime),
      endTime:
        input.endTime === null ? null : dateTimeToTimestamp(input.endTime),
      orderValue: input.orderValue,
      updatedAt: new Date(),
    })
    .where(and(eq(calendarEntry.id, entryId), eq(calendarEntry.userId, userId)))
    .returning({ id: calendarEntry.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}

/** 带时间条目的所属日期归一为开始日期;无时间条目取提交 date(BR-04)。 */
function entryDateOf(input: {
  date: string;
  startTime: string | null;
}): string {
  return input.startTime === null
    ? input.date
    : dateOfDateTime(input.startTime);
}

/**
 * 单行 DELETE,条件同更新;条目不存在或不属于该用户时抛未找到(NOT_FOUND)。
 * AI 通道(携 confirmRequestId)先经确认断言(BR-3 未经确认不删除、
 * BR-4 当轮有效),断言不过不产生任何写副作用;页面通道不携带,走既有
 * AlertDialog 二次确认口径。
 */
export async function deleteEntry(
  userId: string,
  entryId: string,
  opts?: { confirmRequestId?: string },
): Promise<void> {
  if (opts?.confirmRequestId !== undefined) {
    await assertDeleteConfirmed(userId, opts.confirmRequestId);
  }
  const rows = await db
    .delete(calendarEntry)
    .where(and(eq(calendarEntry.id, entryId), eq(calendarEntry.userId, userId)))
    .returning({ id: calendarEntry.id });
  if (rows.length === 0) {
    throw new ApiError(API_ERROR.NOT_FOUND);
  }
}
