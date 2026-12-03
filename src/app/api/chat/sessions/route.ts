/**
 * 会话集合端点:列表(GET)与创建(POST);创建走服务端默认模型装配
 * (首个凭据 + env 模型名),回新会话 id。
 */
import { chatCreateSession, listSessions } from "@/ai/agent-client";
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import {
  chatSessionCreateSchema,
  chatSessionsQuerySchema,
} from "@/app/api/chat/request";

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

/** 会话创建写端点:挂到指定 agent,回新会话 id。 */
export async function POST(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    chatSessionCreateSchema,
    (_userId, input) => chatCreateSession(input.agentId, cookie),
  );
  return respondWith(result);
}
