/**
 * admin 域统一接口端点词汇:agent 清单/创建/更新的 URL、方法与请求组装
 * 单一来源;载荷经响应契约 schema 复验(admin view 同源)。
 */
import { requestContractResult } from "@/api/contract";
import {
  API_ROUTES,
  apiAdminAgent,
  apiAdminAgentGuidance,
  apiAdminAgentPublish,
  apiAdminAgentTools,
  apiAdminModelConfig,
  apiAdminPosition,
  apiAdminTool,
  apiAdminToolAffectedAgents,
  apiAdminToolState,
} from "@/app/api/routes";
import type { CredentialTypeItem } from "@/share/ai/agent-client";
import type { AiErrorCode } from "@/share/ai/error";
import type { ApiResult, ApiErrorCode } from "@/config/error";
import {
  adminAgentCreatedViewSchema,
  adminAgentViewSchema,
  adminAgentViewsSchema,
  adminAgentToolsViewSchema,
  type AdminAgentView,
  type AdminAgentToolsUpdateInput,
  type AdminAgentToolsView,
  type AgentChatConfigView,
} from "@/feature/admin/validation";
import {
  adminAgentGuidanceViewSchema,
  type AdminAgentGuidanceInput,
  type AdminAgentGuidanceView,
} from "@/feature/agent-guidance/validation";
import {
  adminToolAffectedAgentsSchema,
  adminToolViewSchema,
  adminToolViewsSchema,
  type AdminToolAffectedAgents,
  type AdminToolCreateInput,
  type AdminToolStateInput,
  type AdminToolUpdateInput,
  type AdminToolView,
} from "@/feature/tool/validation";
import {
  credentialTypeItemsSchema,
  modelConfigViewSchema,
  modelConfigViewsSchema,
  type ModelConfigView,
} from "@/feature/model-config/validation";
import {
  positionViewSchema,
  positionViewsSchema,
  type AdminPositionCreateInput,
  type AdminPositionUpdateInput,
  type PositionView,
} from "@/feature/position/validation";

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
    credentialTypeItemsSchema,
  );
}

// ── 工具域端点词汇(工具管理与 agent 工具配置) ──

/** 读端点:列全量工具清单(分类、启用状态、连接配置与凭据关联标记)。 */
export function fetchAdminTools(): Promise<
  ApiResult<AdminToolView[], ApiErrorCode | AiErrorCode>
> {
  return requestContractResult<AdminToolView[]>(
    API_ROUTES.adminTools,
    undefined,
    adminToolViewsSchema,
  );
}

/** 写端点:创建 mcp 工具(默认禁用,业务裁决),回执为工具视图。 */
export function fetchAdminCreateTool(
  input: AdminToolCreateInput,
): Promise<ApiResult<AdminToolView, ApiErrorCode | AiErrorCode>> {
  return requestContractResult<AdminToolView>(
    API_ROUTES.adminTools,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    adminToolViewSchema,
  );
}

/** 写端点:更新指定工具元数据(key 与分类不可改),载荷为更新后视图。 */
export function fetchAdminUpdateTool(
  toolId: string,
  input: AdminToolUpdateInput,
): Promise<ApiResult<AdminToolView, ApiErrorCode | AiErrorCode>> {
  return requestContractResult<AdminToolView>(
    apiAdminTool(toolId),
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    adminToolViewSchema,
  );
}

/** 写端点:启用/禁用指定工具;禁用即物理踢出,须携带确认弹窗结论
 *  (confirmKick),未确认被服务端拒绝(TOOL_KICK_REQUIRED)。 */
export function fetchAdminSetToolState(
  toolId: string,
  input: AdminToolStateInput,
): Promise<ApiResult<AdminToolView, ApiErrorCode | AiErrorCode>> {
  return requestContractResult<AdminToolView>(
    apiAdminToolState(toolId),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    adminToolViewSchema,
  );
}

/** 读端点:禁用前反查受影响 agent 清单(确认弹窗载荷)。 */
export function fetchAdminToolAffectedAgents(
  toolId: string,
): Promise<ApiResult<AdminToolAffectedAgents, ApiErrorCode | AiErrorCode>> {
  return requestContractResult<AdminToolAffectedAgents>(
    apiAdminToolAffectedAgents(toolId),
    undefined,
    adminToolAffectedAgentsSchema,
  );
}

/** 写端点:替换指定 agent 的工具集(整组替换;写入时 DB 层原子校验
 *  启用门控,未启用工具被拒绝 TOOL_DISABLED)。 */
export function fetchAdminUpdateAgentTools(
  agentId: string,
  input: AdminAgentToolsUpdateInput,
): Promise<ApiResult<undefined, ApiErrorCode | AiErrorCode>> {
  return requestContractResult(apiAdminAgentTools(agentId), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

/** 读端点:读指定 agent 当前工具集(agent 工具区段复选初始态)。 */
export function fetchAdminAgentTools(
  agentId: string,
): Promise<ApiResult<AdminAgentToolsView, ApiErrorCode>> {
  return requestContractResult<AdminAgentToolsView>(
    apiAdminAgentTools(agentId),
    undefined,
    adminAgentToolsViewSchema,
  );
}

// ── 引导配置端点词汇(平台角色主动发问配置;agent 设置区段回显与保存) ──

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

// ── 发布域端点词汇(平台角色发布管理;BR-05 弹窗确认后唯一通道) ──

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

// ── 职位域端点词汇(职位清单维护) ──

/** 读端点:列职位清单(创建底稿,无发布语义)。 */
export function fetchAdminPositions(): Promise<
  ApiResult<PositionView[], ApiErrorCode>
> {
  return requestContractResult<PositionView[]>(
    API_ROUTES.adminPositions,
    undefined,
    positionViewsSchema,
  );
}

/** 写端点:创建职位(名称唯一,重复归一 INVALID_INPUT),回执为职位视图。 */
export function fetchAdminCreatePosition(
  input: AdminPositionCreateInput,
): Promise<ApiResult<PositionView, ApiErrorCode>> {
  return requestContractResult<PositionView>(
    API_ROUTES.adminPositions,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    positionViewSchema,
  );
}

/** 写端点:更新职位(缺省合并,改名唯一排除自身),载荷为更新后视图。 */
export function fetchAdminUpdatePosition(
  positionId: string,
  input: AdminPositionUpdateInput,
): Promise<ApiResult<PositionView, ApiErrorCode>> {
  return requestContractResult<PositionView>(
    apiAdminPosition(positionId),
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    positionViewSchema,
  );
}

/** 写端点:删除职位(硬删,删除即移出清单,不追溯已创建用户级角色),
 *  成功无载荷。 */
export function fetchAdminDeletePosition(
  positionId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult(apiAdminPosition(positionId), {
    method: "DELETE",
  });
}
