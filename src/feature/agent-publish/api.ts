/**
 * 发布域统一接口端点词汇:平台角色发布管理端点(BR-05 弹窗确认后唯一
 * 通道)的 URL、方法与请求组装单一来源。
 */
import { requestContractResult } from "@/share/api/contract";
import { apiAdminAgentPublish } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";

/** 写端点:设置指定平台 agent 发布状态(幂等无效果;写端点成功无载荷)。 */
export function fetchAdminSetAgentPublish(
  agentId: string,
  input: { published: boolean },
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminAgentPublish(agentId), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}
