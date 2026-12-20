/**
 * agent 记忆开关内部读端点（AXY-57）：python 记忆中间件工厂按 agent 反查
 * 是否开启长期记忆。服务级令牌守卫（AGENT_SERVICE_TOKEN），无会话语义；
 * agentId 必填；缺行/预定义实例按关闭（false）；查询异常留痕归
 * LOAD_FAILED。
 */
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { readAgentMemoryEnabled } from "@/feature/agent-publish/application/usecases/queries";
import { agentMemoryStateSchema } from "@/feature/agent-publish/validation";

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
    const memoryEnabled = await readAgentMemoryEnabled(agentId);
    const parsed = agentMemoryStateSchema.safeParse({ memoryEnabled });
    if (!parsed.success) {
      logger.error({ err: parsed.error }, "记忆开关载荷偏离契约");
      return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
    }
    return respondWith({ ok: true, data: parsed.data });
  } catch (error) {
    logger.error({ err: error }, "记忆开关查询失败");
    return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
  }
}
