/**
 * 观测域管理端统一接口请求层:管理员只读查询会话列表与会话内调用记录;
 * 响应载荷经域契约 schema 复验。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiAdminObservabilitySessionCalls } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  observabilitySessionCallsViewSchema,
  observabilitySessionViewsSchema,
  observabilityUsageSummarySchema,
  type ObservabilitySessionCallsView,
  type ObservabilitySessionView,
  type ObservabilityUsageSummary,
} from "@/feature/observability/validation";

/** 读端点:管理员查询全部用户观测会话列表。 */
export function fetchObservabilitySessions(): Promise<
  ApiResult<ObservabilitySessionView[], ApiErrorCode>
> {
  return requestContractResult<ObservabilitySessionView[]>(
    API_ROUTES.adminObservabilitySessions,
    undefined,
    observabilitySessionViewsSchema,
  );
}

/** 读端点:管理员查询指定会话内模型调用记录与完整上下文。 */
export function fetchObservabilitySessionCalls(
  sessionId: string,
): Promise<ApiResult<ObservabilitySessionCallsView, ApiErrorCode>> {
  return requestContractResult<ObservabilitySessionCallsView>(
    apiAdminObservabilitySessionCalls(sessionId),
    undefined,
    observabilitySessionCallsViewSchema,
  );
}

/** 读端点:管理员查询全部留存记录按来源与按模型用量汇总。 */
export function fetchObservabilityUsageSummary(): Promise<
  ApiResult<ObservabilityUsageSummary, ApiErrorCode>
> {
  return requestContractResult<ObservabilityUsageSummary>(
    API_ROUTES.adminObservabilityUsage,
    undefined,
    observabilityUsageSummarySchema,
  );
}
