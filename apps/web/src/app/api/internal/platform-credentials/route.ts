/**
 * 平台凭据引用内部读端点:python 侧跨属主共享策略反查平台模型配置关联
 * 的框架凭据引用(ownerId=凭据属主管理员)。服务级令牌守卫同 agent-owners,
 * 无会话语义不入统一契约切面变体;查询异常留痕后归一加载失败(LOAD_FAILED)。
 */
import { listPlatformCredentialRefs } from "@/feature/model-config/application/usecases/queries";
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { platformCredentialRefsSchema } from "@/feature/model-config/validation";

export async function GET(request: Request): Promise<Response> {
  const token = request.headers.get("x-service-token") ?? "";
  if (token === "" || token !== process.env.AGENT_SERVICE_TOKEN) {
    return respondWith({ ok: false, error: API_ERROR.UNAUTHORIZED });
  }
  try {
    const refs = await listPlatformCredentialRefs();
    const parsed = platformCredentialRefsSchema.safeParse({ refs });
    if (!parsed.success) {
      logger.error({ err: parsed.error }, "平台凭据引用载荷偏离契约");
      return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
    }
    return respondWith({ ok: true, data: parsed.data });
  } catch (error) {
    logger.error({ err: error }, "平台凭据引用清单查询失败");
    return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
  }
}
