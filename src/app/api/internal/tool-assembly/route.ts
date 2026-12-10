/**
 * 工具装配内部读端点:python extra_agent_tools 工厂按 agent 反查已启用
 * 绑定工具(internal 持注册表 key;mcp 持连接配置与凭据引用,密钥不经
 * 本端点)。服务级令牌守卫同 agent-owners,无会话语义不入统一契约
 * 切面变体;查询异常留痕后归一加载失败(LOAD_FAILED)。
 */
import { listToolAssembly } from "@/feature/tool/application/usecases/queries";
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { toolAssemblySchema } from "@/feature/tool/validation";

export async function GET(request: Request): Promise<Response> {
  const token = request.headers.get("x-service-token") ?? "";
  if (token === "" || token !== process.env.AGENT_SERVICE_TOKEN) {
    return respondWith({ ok: false, error: API_ERROR.UNAUTHORIZED });
  }
  const agentId = new URL(request.url).searchParams.get("agentId") ?? "";
  if (agentId === "") {
    return respondWith({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
  }
  try {
    const assembly = await listToolAssembly(agentId);
    const parsed = toolAssemblySchema.safeParse(assembly);
    if (!parsed.success) {
      logger.error({ err: parsed.error }, "工具装配载荷偏离契约");
      return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
    }
    return respondWith({ ok: true, data: parsed.data });
  } catch (error) {
    logger.error({ err: error }, "工具装配清单查询失败");
    return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
  }
}
