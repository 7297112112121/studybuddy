/**
 * 平台级角色引导配置端点:当前配置读(GET)与主动发问开关设置(PUT),
 * 管理员变体契约切面;读未配置行归一 {false, null},写经服务层存在性
 * 校验与开关置空语义。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { getAgentGuidance } from "@/feature/agent-guidance/application/usecases/queries";
import { setAgentGuidance } from "@/feature/agent-guidance/application/usecases/service";
import { adminAgentGuidanceSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

type RouteContext = { params: Promise<{ id: string }> };

/** 引导配置读端点:未配置 agent 归一回 {false, null}(表单回显数据源)。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      const guidance = await getAgentGuidance(id);
      return guidance ?? { proactiveOnboarding: false, openingPrompt: null };
    },
  );
  return respondWith(result);
}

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
