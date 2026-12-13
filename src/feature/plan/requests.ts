/**
 * 计划域统一接口端点词汇:读/写端点的 URL、方法与请求体组装单一来源,
 * 供计划 store 读/写编排调用;本文件不触碰状态,不依赖 stores。
 */
import { requestContractResult } from "@/share/api/contract";
import {
  API_ROUTES,
  apiPlan,
  apiPlanEntries,
  apiPlanEntry,
} from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  calendarEntryViewsSchema,
  type CalendarEntryView,
} from "@/feature/calendar/validation";
import {
  planEntriesViewSchema,
  planViewSchema,
  planViewsSchema,
  type PlanCreateInput,
  type PlanEntriesView,
  type PlanRenameInput,
  type PlanView,
} from "@/feature/plan/validation";

/** 读端点:名下计划集合,载荷经响应契约 schema 复验。 */
export function fetchPlans(): Promise<ApiResult<PlanView[], ApiErrorCode>> {
  return requestContractResult<PlanView[]>(
    API_ROUTES.plans,
    undefined,
    planViewsSchema,
  );
}

/** 读端点:计划线性视图载荷(计划头含派生区间 + 排序定型成员集合)。 */
export function fetchPlanEntries(
  planId: string,
): Promise<ApiResult<PlanEntriesView, ApiErrorCode>> {
  return requestContractResult<PlanEntriesView>(
    apiPlanEntries(planId),
    undefined,
    planEntriesViewSchema,
  );
}

/** 读端点:本人无计划日程集合(收纳候选,scope=unplanned)。 */
export function fetchUnplannedEntries(): Promise<
  ApiResult<CalendarEntryView[], ApiErrorCode>
> {
  return requestContractResult<CalendarEntryView[]>(
    `${API_ROUTES.calendarEntries}?scope=unplanned`,
    undefined,
    calendarEntryViewsSchema,
  );
}

/** 写端点:新建计划,成功载荷为计划视图。 */
export function createPlanRequest(
  input: PlanCreateInput,
): Promise<ApiResult<PlanView, ApiErrorCode>> {
  return requestContractResult<PlanView>(
    API_ROUTES.plans,
    { method: "POST", body: JSON.stringify(input) },
    planViewSchema,
  );
}

/** 写端点:重命名计划。 */
export function renamePlanRequest(
  planId: string,
  input: PlanRenameInput,
): Promise<ApiResult> {
  return requestContractResult(apiPlan(planId), {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

/** 写端点:删除计划(成员日程保留,归属解除在服务端完成)。 */
export function deletePlanRequest(planId: string): Promise<ApiResult> {
  return requestContractResult(apiPlan(planId), { method: "DELETE" });
}

/** 写端点:收纳无计划日程入计划。 */
export function collectPlanEntry(
  planId: string,
  entryId: string,
): Promise<ApiResult> {
  return requestContractResult(apiPlanEntries(planId), {
    method: "POST",
    body: JSON.stringify({ entryId }),
  });
}

/** 写端点:将日程移出计划(归属与定序值置空,条目保留)。 */
export function removePlanEntryRequest(
  planId: string,
  entryId: string,
): Promise<ApiResult> {
  return requestContractResult(apiPlanEntry(planId, entryId), {
    method: "DELETE",
  });
}
