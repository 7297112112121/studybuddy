/**
 * 会话历史消息读端点:转发 python 指定会话的消息最新一页,Msg 经加工层
 * 裁剪为 UI message 视图,供聊天线程页面载入时重放;空列表由前端呈现
 * 迎接空态,不设域码。同响应合并 Next 侧会话累计消耗与绑定模型上下文
 * 上限(USER-1),气泡随历史恢复;两者任一取数失败不阻塞消息历史
 * (降级为 0/未配上限)。
 */
import { listSessionMessages } from "@/share/ai/agent-client";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { getChatContextUsage } from "@/feature/chat/application/usecases/context-usage";
import { getAgentModelConfig } from "@/feature/model-config/application/usecases/queries";
import { chatMessagesQuerySchema } from "@/feature/chat/validation";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    chatMessagesQuerySchema,
    async (userId, q) => {
      const messages = await listSessionMessages(
        q.agentId,
        q.sessionId,
        cookie,
        { limit: q.limit },
      );
      const [usedTokens, modelConfig] = await Promise.all([
        getChatContextUsage(userId, q.agentId, q.sessionId).catch(() => null),
        getAgentModelConfig(q.agentId).catch(() => null),
      ]);
      return {
        messages,
        usage: { usedTokens: usedTokens ?? 0 },
        contextLimit: modelConfig?.contextLimit ?? null,
      };
    },
  );
  return respondWith(result);
}
