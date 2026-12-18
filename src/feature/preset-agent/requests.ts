/**
 * 预定义域统一接口端点词汇:预定义清单、添加实例与白名单换绑的 URL、
 * 方法与请求组装单一来源;载荷经响应契约 schema 复验(契约与后端签名
 * 同源,AXY-50)。契约码类型并入域码,失败分支交统一契约切面。
 */
import { requestContractResult } from "@/share/api/contract";
import {
  API_ROUTES,
  apiAdminAgentModelBinding,
  apiPresetAgentInstance,
} from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type { PresetErrorCode } from "@/feature/preset-agent/error";
import {
  presetAgentCreatedViewSchema,
  presetAgentsEnvelopeSchema,
  type PresetAgentCreatedView,
  type PresetAgentModelBindingUpdateInput,
  type PresetAgentView,
} from "@/feature/preset-agent/validation";

/** 预定义域失败码并集:公共码 + 域码。 */
type PresetApiErrorCode = ApiErrorCode | PresetErrorCode;

/** 读端点:列预定义清单(登记表合并后的 added/agentId 视图,信封带 presets 键)。 */
export function fetchPresetAgents(): Promise<
  ApiResult<{ presets: PresetAgentView[] }, PresetApiErrorCode>
> {
  return requestContractResult<{ presets: PresetAgentView[] }>(
    API_ROUTES.presetAgents,
    undefined,
    presetAgentsEnvelopeSchema,
  );
}

/** 写端点:按预定义标识实例化(两步事务,防重服务端原子判定),回实例 id。 */
export function fetchPresetAddInstance(
  presetId: string,
): Promise<ApiResult<PresetAgentCreatedView, PresetApiErrorCode>> {
  return requestContractResult<PresetAgentCreatedView>(
    apiPresetAgentInstance(presetId),
    { method: "POST" },
    presetAgentCreatedViewSchema,
  );
}

/** 写端点:预定义实例白名单换绑(唯一可变更项,BR-03)。 */
export function fetchAdminAgentModelBinding(
  agentId: string,
  input: PresetAgentModelBindingUpdateInput,
): Promise<ApiResult<undefined, PresetApiErrorCode>> {
  return requestContractResult(apiAdminAgentModelBinding(agentId), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}
