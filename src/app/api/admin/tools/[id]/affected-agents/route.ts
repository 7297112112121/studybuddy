/**
 * admin 域工具受影响 agent 端点:禁用前反查绑定该工具的 agent 清单
 * (GET)走管理员契约变体,载荷供禁用确认弹窗。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { listAffectedAgents } from "@/feature/tool/application/usecases/service";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

type RouteContext = { params: Promise<{ id: string }> };

/** 受影响 agent 清单读端点:绑定 agentId 经框架端点补全名称。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listAffectedAgents(id, cookie),
  );
  return respondWith(result);
}
