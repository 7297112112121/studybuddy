/**
 * admin 域统一接口端点词汇:agent 清单/创建/更新的 URL、方法与请求组装
 * 单一来源;载荷经响应契约 schema 复验(admin view 同源)。
 */
import { z } from "zod";

import { requestContractResult } from "@/api/contract";
import {
  API_ROUTES,
  apiAdminAgent,
  apiAdminModelConfig,
} from "@/app/api/routes";
import type {
  AdminAgentView,
  AgentChatConfigView,
  ModelConfigView,
} from "@/app/api/admin/response";
import {
  adminAgentViewSchema,
  modelConfigViewSchema,
} from "@/app/api/admin/response";
import type { CredentialTypeItem } from "@/ai/agent-client";
import type { AiErrorCode } from "@/ai/error";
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

/** 写端点:创建 agent(名称、系统提示词、框架配置与模型绑定全量),回执为新资源 id。 */
export function fetchAdminCreateAgent(input: {
  name: string;
  systemPrompt: string;
  chatConfig: AgentChatConfigView;
  modelConfigId: string;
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

/** 写端点:更新指定 agent(整表单全量提交,chatConfig 提交即整组替换),
 *  载荷为更新后视图。 */
export function fetchAdminUpdateAgent(
  agentId: string,
  input: {
    name?: string;
    systemPrompt?: string;
    chatConfig?: AgentChatConfigView;
    modelConfigId: string;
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

/** 写端点:删除指定 agent(python 侧级联删其会话),成功无载荷。 */
export function fetchAdminDeleteAgent(
  agentId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminAgent(agentId), {
    method: "DELETE",
  });
}

/** 读端点:列平台模型配置(不含密钥),模型配置页取数用。 */
export function fetchAdminModelConfigs(): Promise<
  ApiResult<ModelConfigView[], ApiErrorCode>
> {
  return requestContractResult<ModelConfigView[]>(
    API_ROUTES.adminModelConfigs,
    undefined,
    z.array(modelConfigViewSchema),
  );
}

/** 写端点:创建模型配置(密钥入框架凭据存储),回执为配置视图。 */
export function fetchAdminCreateModelConfig(input: {
  name: string;
  providerType: string;
  model: string;
  apiKey: string;
  baseUrl?: string;
}): Promise<ApiResult<ModelConfigView, ApiErrorCode>> {
  return requestContractResult<ModelConfigView>(
    API_ROUTES.adminModelConfigs,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    modelConfigViewSchema,
  );
}

/** 写端点:更新模型配置(apiKey 留空 = 保留旧值),载荷为更新后视图。 */
export function fetchAdminUpdateModelConfig(
  configId: string,
  input: {
    name?: string;
    providerType?: string;
    model?: string;
    apiKey?: string;
    baseUrl?: string;
  },
): Promise<ApiResult<ModelConfigView, ApiErrorCode>> {
  return requestContractResult<ModelConfigView>(
    apiAdminModelConfig(configId),
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    modelConfigViewSchema,
  );
}

/** 写端点:删除模型配置(被 agent 绑定时服务端阻止,AI 域占用码折算),
 *  成功无载荷。 */
export function fetchAdminDeleteModelConfig(
  configId: string,
): Promise<ApiResult<undefined, ApiErrorCode | AiErrorCode>> {
  return requestContractResult(apiAdminModelConfig(configId), {
    method: "DELETE",
  });
}

/** 读端点:列官方凭据类型注册表(类型判别值与展示名),表单下拉源。 */
export function fetchAdminCredentialTypes(): Promise<
  ApiResult<CredentialTypeItem[], ApiErrorCode>
> {
  return requestContractResult<CredentialTypeItem[]>(
    API_ROUTES.adminCredentialTypes,
    undefined,
    z.array(z.object({ type: z.string(), title: z.string() })),
  );
}
