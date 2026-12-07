/**
 * admin 域统一接口端点词汇:agent 清单/创建/更新的 URL、方法与请求组装
 * 单一来源;载荷经响应契约 schema 复验(admin view 同源)。
 */
import { z } from "zod";

import { requestContractResult } from "@/api/contract";
import {
  API_ROUTES,
  apiAdminAgent,
} from "@/app/api/routes";
import type {
  AdminAgentView,
  AgentChatConfigView,
} from "@/app/api/admin/response";
import { adminAgentViewSchema } from "@/app/api/admin/response";
import type { ApiResult, ApiErrorCode } from "@/common/error";

/** admin agent 视图数组复验(schema 真源在响应契约文件)。 */
const adminAgentViewsSchema = z.array(adminAgentViewSchema);

/** 创建回执 wire 契约:框架回资源 id。 */
const adminAgentCreatedViewSchema = z.object({ id: z.string() });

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

/** 写端点:创建 agent(名称、系统提示词与框架配置全量),回执为新资源 id。 */
export function fetchAdminCreateAgent(input: {
  name: string;
  systemPrompt: string;
  chatConfig: AgentChatConfigView;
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

/** 写端点:更新指定 agent(部分更新,chatConfig 提交即整组替换),载荷为更新后视图。 */
export function fetchAdminUpdateAgent(
  agentId: string,
  input: { name?: string; systemPrompt?: string; chatConfig?: AgentChatConfigView },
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

/** 写端点:删除指定 agent(python 侧级联删其会话),成功无载荷。 */
export function fetchAdminDeleteAgent(
  agentId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminAgent(agentId), {
    method: "DELETE",
  });
}
