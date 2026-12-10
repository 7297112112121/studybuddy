/**
 * chat 域统一接口端点词汇:agent/会话列表与会话历史读端点的 URL、方法
 * 与请求组装单一来源;聊天消息流经 AI SDK transport 指向自有触发端点,
 * 不经本文件。
 */
import { requestContractResult } from "@/api/contract";
import { API_ROUTES, apiChatUserRole } from "@/app/api/routes";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import {
  chatAgentViewsSchema,
  chatMessageViewsSchema,
  chatSessionCreatedViewSchema,
  chatSessionViewsSchema,
  type ChatAgentView,
  type ChatMessageView,
  type ChatSessionView,
} from "@/feature/chat/validation";
import {
  userRoleViewSchema,
  userRoleViewsSchema,
  type UserRoleUpdateInput,
  type UserRoleUpsertInput,
  type UserRoleView,
} from "@/feature/user-role/validation";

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
