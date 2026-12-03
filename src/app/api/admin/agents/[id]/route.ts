/** admin 域单条 agent 端点:更新(PATCH)走管理员契约变体,部分更新。 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { adminUpdateAgent } from "@/ai/agent-client";
import { adminAgentUpdateSchema } from "@/app/api/admin/request";

type RouteContext = { params: Promise<{ id: string }> };

/** 更新指定 agent;agent 不存在按 AI 域缺失码归一(AGENT_MISSING)。 */
export async function PATCH(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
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
    adminAgentUpdateSchema,
    (_userId, input) => adminUpdateAgent(id, input, cookie),
  );
  return respondWith(result);
}
