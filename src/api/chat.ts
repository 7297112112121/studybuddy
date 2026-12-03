/**
 * chat 域统一接口端点词汇:agent/会话列表与会话历史读端点的 URL、方法
 * 与请求组装单一来源;聊天消息流经 AI SDK transport 指向自有触发端点,
 * 不经本文件。
 */
import { z } from "zod";

import { requestContractResult } from "@/api/contract";
import { API_ROUTES } from "@/app/api/routes";
import type { ApiErrorCode, ApiResult } from "@/common/error";
import {
  chatAgentViewSchema,
  chatMessageViewSchema,
  chatSessionViewSchema,
  type ChatAgentView,
  type ChatMessageView,
  type ChatSessionView,
} from "@/app/api/chat/response";

/** 读端点:列当前用户可见 agent,载荷经响应契约 schema 复验。 */
export function fetchChatAgents(): Promise<
  ApiResult<ChatAgentView[], ApiErrorCode>
> {
  return requestContractResult<ChatAgentView[]>(
    API_ROUTES.chatAgents,
    undefined,
    z.array(chatAgentViewSchema),
  );
}

/** 读端点:列指定 agent 下的会话摘要,载荷经响应契约 schema 复验。 */
export function fetchChatSessions(
  agentId: string,
): Promise<ApiResult<ChatSessionView[], ApiErrorCode>> {
  return requestContractResult<ChatSessionView[]>(
    `${API_ROUTES.chatSessions}?agentId=${encodeURIComponent(agentId)}`,
    undefined,
    z.array(chatSessionViewSchema),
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
    z.object({ id: z.string() }),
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
    z.array(chatMessageViewSchema),
  );
}
