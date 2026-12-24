/**
 * 投送域统一接口端点词汇:投送规则清单/创建/更新/启停/删除的 URL、方法
 * 与请求组装单一来源;载荷经响应契约 schema 复验(dispatch view 同源)。
 */
import { requestContractResult } from "@/share/api/contract";
import {
  API_ROUTES,
  apiAdminDispatchRule,
  apiAdminDispatchRuleEnabled,
} from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  dispatchRuleCreatedViewSchema,
  dispatchRuleViewSchema,
  dispatchRuleViewsSchema,
  type DispatchRuleCreateInput,
  type DispatchRuleUpdateInput,
  type DispatchRuleView,
} from "@/feature/dispatch/validation";

/** 读端点:列指定 agent 的投送规则清单。 */
export function fetchDispatchRules(
  agentId: string,
): Promise<ApiResult<DispatchRuleView[], ApiErrorCode>> {
  return requestContractResult<DispatchRuleView[]>(
    `${API_ROUTES.adminDispatchRules}?agentId=${encodeURIComponent(agentId)}`,
    undefined,
    dispatchRuleViewsSchema,
  );
}

/** 写端点:创建定时投送规则,回规则 id。 */
export function fetchCreateDispatchRule(
  input: DispatchRuleCreateInput,
): Promise<ApiResult<{ id: string }, ApiErrorCode>> {
  return requestContractResult<{ id: string }>(
    API_ROUTES.adminDispatchRules,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    dispatchRuleCreatedViewSchema,
  );
}

/** 写端点:更新指定投送规则(部分更新语义)。 */
export function fetchUpdateDispatchRule(
  ruleId: string,
  input: DispatchRuleUpdateInput,
): Promise<ApiResult<DispatchRuleView, ApiErrorCode>> {
  return requestContractResult<DispatchRuleView>(
    apiAdminDispatchRule(ruleId),
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    dispatchRuleViewSchema,
  );
}

/** 写端点:启用/停用指定投送规则(风险确认后的动作,成功无载荷)。 */
export function fetchSetDispatchRuleEnabled(
  ruleId: string,
  enabled: boolean,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminDispatchRuleEnabled(ruleId), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ enabled }),
  });
}

/** 写端点:删除指定投送规则(成功无载荷)。 */
export function fetchDeleteDispatchRule(
  ruleId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminDispatchRule(ruleId), {
    method: "DELETE",
  });
}
