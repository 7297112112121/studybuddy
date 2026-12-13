/**
 * 日历域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供各域 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiCalendarEntry } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  calendarEntryViewsSchema,
  type CalendarEntryInput,
  type CalendarEntryView,
} from "@/feature/calendar/validation";

/** 读端点:按周锚点(周一)取条目集合,以数据载荷(data)携带条目视图,
    载荷经响应契约 schema 复验。 */
export function fetchCalendarEntries(
  weekStart: string,
): Promise<ApiResult<CalendarEntryView[], ApiErrorCode>> {
  return requestContractResult<CalendarEntryView[]>(
    `${API_ROUTES.calendarEntries}?week=${encodeURIComponent(weekStart)}`,
    undefined,
    calendarEntryViewsSchema,
  );
}

/** 写端点:新增条目,成功载荷为新建条目视图(页面不消费,AI 工具读回)。 */
export function createCalendarEntry(
  input: CalendarEntryInput,
): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.calendarEntries, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

/** 写端点:更新指定条目。 */
export function updateCalendarEntry(
  entryId: string,
  input: CalendarEntryInput,
): Promise<ApiResult> {
  return requestContractResult(apiCalendarEntry(entryId), {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

/** 写端点:删除指定条目。 */
export function deleteCalendarEntry(entryId: string): Promise<ApiResult> {
  return requestContractResult(apiCalendarEntry(entryId), {
    method: "DELETE",
  });
}

/** 确认标记端点:用户点击确认卡片后标记确认(当轮有效,过期归一
 *  AI_CALENDAR_CONFIRM_MISSING;未经确认的删除由服务端防线拒绝)。 */
export function confirmCalendarDelete(requestId: string): Promise<ApiResult> {
  return requestContractResult(API_ROUTES.calendarConfirmDelete, {
    method: "POST",
    body: JSON.stringify({ requestId }),
  });
}
