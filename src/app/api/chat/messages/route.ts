/**
 * 会话历史消息读端点:转发 python 指定会话的消息最新一页,Msg 经加工层
 * 裁剪为 UI message 视图,供聊天线程页面载入时重放;空列表由前端呈现
 * 迎接空态,不设域码。
 */
import { listSessionMessages } from "@/share/ai/agent-client";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { chatMessagesQuerySchema } from "@/feature/chat/validation";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    chatMessagesQuerySchema,
    (_userId, q) =>
      listSessionMessages(q.agentId, q.sessionId, cookie, { limit: q.limit }),
  );
  return respondWith(result);
}
