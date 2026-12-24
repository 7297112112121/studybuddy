/**
 * admin 域统一接口端点词汇:平台 agent 清单/创建/更新/删除的 URL、方法
 * 与请求组装单一来源;载荷经响应契约 schema 复验(admin view 同源)。
 * (AXY-31:创建/删除词汇恢复。)
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiAdminAgent } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  adminAgentCreatedViewSchema,
  adminAgentViewSchema,
  adminAgentViewsSchema,
  type AdminAgentView,
  type AgentChatConfigView,
} from "@/feature/admin/validation";

/** 读端点:列平台 agent 清单(含系统提示词与可编辑标记)。 */
export function fetchAdminAgents(): Promise<
  ApiResult<AdminAgentView[], ApiErrorCode>
> {
  return requestContractResult<AdminAgentView[]>(
    API_ROUTES.adminAgents,
    undefined,
    adminAgentViewsSchema,
  );
}

/** 写端点:创建 agent(一步填全,可选字段留空走框架出厂默认),回新 id。 */
export function fetchAdminCreateAgent(input: {
  name: string;
  systemPrompt?: string;
  chatConfig?: AgentChatConfigView;
  modelConfigId?: string;
}): Promise<ApiResult<{ id: string }, ApiErrorCode>> {
  return requestContractResult<{ id: string }>(
    API_ROUTES.adminAgents,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    adminAgentCreatedViewSchema,
  );
}

/** 写端点:删除指定 agent(框架级联删全部会话,Next 侧行随链清理)。 */
export function fetchAdminDeleteAgent(
  agentId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminAgent(agentId), {
    method: "DELETE",
  });
}

/** 写端点:更新指定 agent(整表单全量提交,chatConfig 提交即整组替换),
 *  载荷为更新后视图。 */
export function fetchAdminUpdateAgent(
  agentId: string,
  input: {
    name?: string;
    systemPrompt?: string;
    chatConfig?: AgentChatConfigView;
    modelConfigId: string;
    memoryEnabled?: boolean;
  },
): Promise<ApiResult<AdminAgentView, ApiErrorCode>> {
  return requestContractResult<AdminAgentView>(
    apiAdminAgent(agentId),
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    adminAgentViewSchema,
  );
}
