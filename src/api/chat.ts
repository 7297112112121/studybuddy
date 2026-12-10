/**
 * chat 域统一接口端点词汇:agent/会话列表与会话历史读端点的 URL、方法
 * 与请求组装单一来源;聊天消息流经 AI SDK transport 指向自有触发端点,
 * 不经本文件。
 */
import { requestContractResult } from "@/api/contract";
import { API_ROUTES } from "@/app/api/routes";
import type { ApiErrorCode, ApiResult } from "@/common/error";
import {
  chatAgentViewsSchema,
  chatMessageViewsSchema,
  chatSessionCreatedViewSchema,
  chatSessionViewsSchema,
  type ChatAgentView,
  type ChatMessageView,
  type ChatSessionView,
} from "@/validation/chat";
import {
  type UserRoleUpdateInput,
  type UserRoleUpsertInput,
  type UserRoleView,
} from "@/validation/user-role";

/** 读端点:列当前用户可见 agent,载荷经响应契约 schema 复验。 */
export function fetchChatAgents(): Promise<
  ApiResult<ChatAgentView[], ApiErrorCode>
> {
  return requestContractResult<ChatAgentView[]>(
    API_ROUTES.chatAgents,
    undefined,
    chatAgentViewsSchema,
  );
}

/** 读端点:列指定 agent 下的会话摘要,载荷经响应契约 schema 复验。 */
export function fetchChatSessions(
  agentId: string,
): Promise<ApiResult<ChatSessionView[], ApiErrorCode>> {
  return requestContractResult<ChatSessionView[]>(
    `${API_ROUTES.chatSessions}?agentId=${encodeURIComponent(agentId)}`,
    undefined,
    chatSessionViewsSchema,
  );
}

/** 写端点:创建会话(服务端默认装配模型配置),回执为新会话 id。 */
export function fetchChatCreateSession(
  agentId: string,
): Promise<ApiResult<{ id: string }, ApiErrorCode>> {
  return requestContractResult<{ id: string }>(
    API_ROUTES.chatSessions,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ agentId }),
    },
    chatSessionCreatedViewSchema,
  );
}

/** 读端点:取指定会话的历史消息最新一页(缺省 10 条),载荷经响应契约
    schema 复验为 UI message 视图。 */
export function fetchChatMessages(
  agentId: string,
  sessionId: string,
): Promise<ApiResult<ChatMessageView[], ApiErrorCode>> {
  return requestContractResult<ChatMessageView[]>(
    `${API_ROUTES.chatMessages}?agentId=${encodeURIComponent(agentId)}&sessionId=${encodeURIComponent(sessionId)}`,
    undefined,
    chatMessageViewsSchema,
  );
}

/** 读端点:列当前用户的用户级角色(归属过滤在后端),载荷经响应契约
    schema 复验。 */
export function fetchChatUserRoles(): Promise<
  ApiResult<UserRoleView[], ApiErrorCode>
> {
  // TODO(实现轨): requestContractResult(API_ROUTES.chatUserRoles, undefined,
  //   userRoleViewsSchema)(src/validation/user-role.ts)
  throw new Error("TODO: fetchChatUserRoles");
}

/** 写端点:创建用户级角色(同职位已有即转修改),回执为角色视图。 */
export function fetchChatUserRoleUpsert(
  input: UserRoleUpsertInput,
): Promise<ApiResult<UserRoleView, ApiErrorCode>> {
  // TODO(实现轨): POST API_ROUTES.chatUserRoles,body 经 userRoleUpsertSchema
  //   形状(positionId/name/prompt),回执经 userRoleViewSchema 复验
  throw new Error(`TODO: fetchChatUserRoleUpsert(${input.positionId})`);
}

/** 写端点:修改用户级角色(部分字段),回执为角色视图。 */
export function fetchChatUserRoleUpdate(
  agentId: string,
  input: UserRoleUpdateInput,
): Promise<ApiResult<UserRoleView, ApiErrorCode>> {
  // TODO(实现轨): PATCH apiChatUserRole(agentId),body 经
  //   userRoleUpdateSchema 形状,回执经 userRoleViewSchema 复验
  throw new Error(
    `TODO: fetchChatUserRoleUpdate(${agentId}, ${Object.keys(input).join(",")})`,
  );
}

/** 写端点:删除用户级角色(框架 agent 级联删其全部会话),无回执载荷。 */
export function fetchChatUserRoleDelete(
  agentId: string,
): Promise<ApiResult<undefined, ApiErrorCode>> {
  // TODO(实现轨): DELETE apiChatUserRole(agentId)
  throw new Error(`TODO: fetchChatUserRoleDelete(${agentId})`);
}
