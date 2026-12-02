/**
 * 会话列表读端点:转发 python 指定 agent 下的会话摘要,供会话选择器
 * 下拉;列表为空由前端呈现空态,不设域码。
 */
import { listSessions } from "@/ai/agent-client";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { chatSessionsQuerySchema } from "@/app/api/chat/request";

export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    chatSessionsQuerySchema,
    (_userId, q) => listSessions(q.agentId, cookie),
  );
  return respondWith(result);
}
