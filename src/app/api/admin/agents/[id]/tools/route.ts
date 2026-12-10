/**
 * admin 域 agent 工具配置端点:agent 工具集整组替换(PUT)与当前绑定
 * 读(GET)走管理员契约变体;写入时事务内行锁校验启用门控(规则 1
 * 原子校验),未启用/缺失工具被拒绝(TOOL_DISABLED / TOOL_MISSING)。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { listAgentToolIds } from "@/feature/tool/application/usecases/queries";
import { updateAgentTools } from "@/feature/tool/application/usecases/service";
import { adminAgentToolsUpdateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

type RouteContext = { params: Promise<{ id: string }> };

/** agent 当前工具集读端点:回原始绑定 id 清单,启用过滤由前端区段做。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => ({ toolIds: await listAgentToolIds(id) }),
  );
  return respondWith(result);
}

/** agent 工具集整组替换写端点:绑定以框架 agent id 为键。 */
export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    adminAgentToolsUpdateSchema,
    (userId, input) => updateAgentTools(id, input, userId),
  );
  return respondWith(result);
}
