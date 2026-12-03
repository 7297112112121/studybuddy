/**
 * admin 域 agent 集合端点:列表(GET)与创建(POST)走管理员契约变体,
 * 写链转发 python agent-service 框架端点。
 */
import { z } from "zod";

import { adminCreateAgent, adminListAgents } from "@/ai/agent-client";
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { adminAgentCreateSchema } from "@/app/api/admin/request";

/** agent 列表读端点:平台 agent 清单(含系统提示词),管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(request, null, z.any(), () =>
    adminListAgents(cookie),
  );
  return respondWith(result);
}

/** agent 创建写端点:名称与系统提示词入框架存储。 */
export async function POST(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    adminAgentCreateSchema,
    (_userId, input) => adminCreateAgent(input, cookie),
  );
  return respondWith(result);
}
