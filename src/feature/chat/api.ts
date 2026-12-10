/**
 * chat 域统一接口端点词汇:agent/会话列表与会话历史读端点的 URL、方法
 * 与请求组装单一来源;聊天消息流经 AI SDK transport 指向自有触发端点,
 * 不经本文件。用户级角色端点词汇在 user-role 域(feature/user-role/api.ts)。
 */
import { requestContractResult } from "@/share/api/contract";
import { API_ROUTES } from "@/config/routes";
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
