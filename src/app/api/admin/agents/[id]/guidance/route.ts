/**
 * 平台级角色引导配置端点:主动发问开关设置(PUT),管理员变体契约切面。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { setAgentGuidance } from "@/services/agent-guidance/service";
import { adminAgentGuidanceSchema } from "@/validation/admin";

type RouteContext = { params: Promise<{ id: string }> };

/** 设置指定平台级角色的引导配置;agent 不存在按缺失(AI_AGENT_MISSING)归一。 */
export async function PUT(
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
    adminAgentGuidanceSchema,
    (operatorId, input) => setAgentGuidance(id, input, operatorId, cookie),
  );
  return respondWith(result);
}
