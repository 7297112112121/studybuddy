/**
 * 模型配置域统一接口端点词汇:模型配置清单/创建/更新/删除与官方凭据类型
 * 清单端点的 URL、方法与请求组装单一来源;载荷经响应契约 schema 复验。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiAdminModelConfig } from "@/config/routes";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import type { AiErrorCode } from "@/share/ai/error";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  credentialTypeItemsSchema,
  modelConfigViewSchema,
  modelConfigViewsSchema,
  type ModelConfigView,
} from "@/feature/model-config/validation";

/** 读端点:列平台模型配置(不含密钥),模型配置页取数用。 */
export function fetchAdminModelConfigs(): Promise<
  ApiResult<ModelConfigView[], ApiErrorCode>
> {
  return requestContractResult<ModelConfigView[]>(
    API_ROUTES.adminModelConfigs,
    undefined,
    modelConfigViewsSchema,
  );
}

/** 写端点:创建模型配置(密钥入框架凭据存储),回执为配置视图。 */
export function fetchAdminCreateModelConfig(input: {
  name: string;
  providerType: string;
  model: string;
  apiKey: string;
  baseUrl?: string;
  contextLimit?: number | null;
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
    contextLimit?: number | null;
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
    credentialTypeItemsSchema,
  );
}
