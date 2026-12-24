/**
 * 发布域统一接口端点词汇:agent 发布管理端点(管理端弹窗确认后唯一
 * 通道)与批改业务绑定读写端点(AXY-51)的 URL、方法与请求组装单一来源。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiAdminAgentPublish } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import type { AgentPublishErrorCode } from "@/feature/agent-publish/error";
import { gradingBindingViewSchema } from "@/feature/agent-publish/validation";
import type {
  GradingBindingUpdateInput,
  GradingBindingView,
} from "@/feature/agent-publish/validation";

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

/** 批改绑定读端点(AXY-51):绑定状态视图(失效运行时推定)+ 全平台
 *  已发布可选清单。 */
export function fetchAdminGradingBinding(): Promise<
  ApiResult<GradingBindingView, ApiErrorCode | AgentPublishErrorCode>
> {
  return requestContractResult(
    API_ROUTES.adminGradingBinding,
    undefined,
    gradingBindingViewSchema,
  );
}

/** 批改绑定写端点(AXY-51):首次绑定与切换同通道(确认弹窗为前置
 *  交互),成功载荷为刷新后视图。 */
export function fetchAdminSetGradingBinding(
  input: GradingBindingUpdateInput,
): Promise<
  ApiResult<GradingBindingView, ApiErrorCode | AgentPublishErrorCode>
> {
  return requestContractResult(
    API_ROUTES.adminGradingBinding,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
    },
    gradingBindingViewSchema,
  );
}
