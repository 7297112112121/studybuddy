/**
 * 用户级角色域统一接口端点词汇:创建/修改/删除端点的 URL、方法与请求
 * 组装单一来源,供 chat 会话选择持有层读/写编排调用;本文件不触碰状态,
 * 不依赖 stores。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES, apiChatUserRole } from "@/config/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  userRoleViewSchema,
  userRoleViewsSchema,
  type UserRoleUpdateInput,
  type UserRoleUpsertInput,
  type UserRoleView,
} from "@/feature/user-role/validation";

/** 读端点:列当前用户的用户级角色(归属过滤在后端),载荷经响应契约
    schema 复验。 */
export function fetchChatUserRoles(): Promise<
  ApiResult<UserRoleView[], ApiErrorCode>
> {
  return requestContractResult(
    API_ROUTES.chatUserRoles,
    undefined,
    userRoleViewsSchema,
  );
}

/** 写端点:创建用户级角色(同职位已有即转修改),回执为角色视图。 */
export function fetchChatUserRoleUpsert(
  input: UserRoleUpsertInput,
): Promise<ApiResult<UserRoleView, ApiErrorCode>> {
  return requestContractResult(
    API_ROUTES.chatUserRoles,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        positionId: input.positionId,
        name: input.name,
        prompt: input.prompt,
      }),
    },
    userRoleViewSchema,
  );
}

/** 写端点:修改用户级角色(部分字段),回执为角色视图。 */
export function fetchChatUserRoleUpdate(
  agentId: string,
  input: UserRoleUpdateInput,
): Promise<ApiResult<UserRoleView, ApiErrorCode>> {
  const body: Record<string, string> = {};
  if (input.name !== undefined) body.name = input.name;
  if (input.prompt !== undefined) body.prompt = input.prompt;
  return requestContractResult(
    apiChatUserRole(agentId),
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    userRoleViewSchema,
  );
}

/** 写端点:删除用户级角色(框架 agent 级联删其全部会话),无回执载荷。 */
export function fetchChatUserRoleDelete(
  agentId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  return requestContractResult<undefined>(
    apiChatUserRole(agentId),
    { method: "DELETE" },
    undefined,
  );
}
