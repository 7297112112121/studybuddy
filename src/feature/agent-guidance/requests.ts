/**
 * 引导配置域统一接口端点词汇:平台角色主动发问配置端点(读回显与写保存)
 * 的 URL、方法与请求组装单一来源。
 */
import { requestContractResult } from "@/share/api/contract";
import { apiAdminAgentGuidance } from "@/config/routes";
import type { AiErrorCode } from "@/share/ai/error";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  adminAgentGuidanceViewSchema,
  type AdminAgentGuidanceInput,
  type AdminAgentGuidanceView,
} from "@/feature/agent-guidance/validation";

/** 读端点:读指定 agent 当前引导配置(未配置归一 {false, null})。 */
export function fetchAdminAgentGuidance(
  agentId: string,
): Promise<ApiResult<AdminAgentGuidanceView, ApiErrorCode>> {
  return requestContractResult<AdminAgentGuidanceView>(
    apiAdminAgentGuidance(agentId),
    undefined,
    adminAgentGuidanceViewSchema,
  );
}

/** 写端点:设置指定 agent 引导配置(开关启用即须带开头提示词;关闭态
    提示词由服务端置空)。 */
export function fetchAdminSetAgentGuidance(
  agentId: string,
  input: AdminAgentGuidanceInput,
): Promise<ApiResult<undefined, ApiErrorCode | AiErrorCode>> {
  return requestContractResult(apiAdminAgentGuidance(agentId), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}
