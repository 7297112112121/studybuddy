/**
 * chat 域统一接口端点词汇:agent/会话列表读端点的 URL、方法与请求组装
 * 单一来源;聊天消息流经 AI SDK transport 指向自有触发端点,不经本文件。
 */
import { z } from "zod";

import { requestContractResult } from "@/api/contract";
import { API_ROUTES } from "@/app/api/routes";
import type { ApiErrorCode, ApiResult } from "@/common/error";
import {
  chatAgentViewSchema,
  chatSessionViewSchema,
  type ChatAgentView,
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
