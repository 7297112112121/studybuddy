/**
 * 工具域统一接口端点词汇:工具管理与 agent 工具配置端点的 URL、方法与
 * 请求组装单一来源;载荷经响应契约 schema 复验。
 */
import { requestContractResult } from "@/share/api/contract";
import {
  API_ROUTES,
  apiAdminAgentTools,
  apiAdminTool,
  apiAdminToolAffectedAgents,
  apiAdminToolGroupAffectedAgents,
  apiAdminToolGroupState,
  apiAdminToolState,
} from "@/config/routes";
import type { AiErrorCode } from "@/share/ai/error";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  adminToolAffectedAgentsSchema,
  adminToolGroupViewSchema,
  adminToolViewSchema,
  adminToolViewsSchema,
  type AdminToolAffectedAgents,
  type AdminToolCreateInput,
  type AdminToolGroupView,
  type AdminToolStateInput,
  type AdminToolUpdateInput,
  type AdminToolView,
} from "@/feature/tool/validation";
import {
  adminAgentToolsViewSchema,
  type AdminAgentToolsUpdateInput,
  type AdminAgentToolsView,
} from "@/feature/admin/validation";

// ── 工具管理端点 ──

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

// ── 工具组端点(AXY-35) ──

/** 写端点:工具组级整体启停(成员行整组联动;停用带踢出确认防线)。 */
export function fetchAdminSetToolGroupState(
  groupKey: string,
  input: AdminToolStateInput,
): Promise<ApiResult<AdminToolGroupView, ApiErrorCode | AiErrorCode>> {
  return requestContractResult<AdminToolGroupView>(
    apiAdminToolGroupState(groupKey),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    adminToolGroupViewSchema,
  );
}

/** 读端点:组停用前反查绑定任一成员工具的 agent 清单(确认弹窗载荷)。 */
export function fetchAdminToolGroupAffectedAgents(
  groupKey: string,
): Promise<ApiResult<AdminToolAffectedAgents, ApiErrorCode | AiErrorCode>> {
  return requestContractResult<AdminToolAffectedAgents>(
    apiAdminToolGroupAffectedAgents(groupKey),
    undefined,
    adminToolAffectedAgentsSchema,
  );
}

// ── agent 工具配置端点 ──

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
