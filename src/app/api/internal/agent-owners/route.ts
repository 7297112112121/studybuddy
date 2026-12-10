/**
 * 平台 agent 属主内部读端点:python 侧跨属主共享策略反查管理员 id 清单。
 * 服务级令牌守卫(AGENT_SERVICE_TOKEN)在 handler 内自守卫,无会话语义
 * 不入统一契约切面变体;查询异常留痕后归一加载失败(LOAD_FAILED)。
 */
import { listAdminUserIds } from "@/feature/auth/application/usecases/queries";
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/common/error";
import { logger } from "@/common/logger";
import { agentOwnersSchema } from "@/feature/auth/validation";

export async function GET(request: Request): Promise<Response> {
  const token = request.headers.get("x-service-token") ?? "";
  if (token === "" || token !== process.env.AGENT_SERVICE_TOKEN) {
    return respondWith({ ok: false, error: API_ERROR.UNAUTHORIZED });
  }
  try {
    const ownerIds = await listAdminUserIds();
    const parsed = agentOwnersSchema.safeParse({ ownerIds });
    if (!parsed.success) {
      logger.error({ err: parsed.error }, "平台属主清单载荷偏离契约");
      return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
    }
    return respondWith({ ok: true, data: parsed.data });
  } catch (error) {
    logger.error({ err: error }, "平台属主清单查询失败");
    return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
  }
}
