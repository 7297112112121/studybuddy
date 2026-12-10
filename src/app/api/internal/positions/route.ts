/**
 * 职位清单内部读端点:python 侧职位读取工具取数,仅管理员配置的职位
 * (不含用户级角色)。服务级令牌守卫同 agent-owners,无会话语义不入
 * 统一契约切面变体;查询异常留痕后归一加载失败(LOAD_FAILED)。
 */
import { listPositions } from "@/feature/position/application/usecases/queries";
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { internalPositionsSchema } from "@/feature/position/validation";

export async function GET(request: Request): Promise<Response> {
  const token = request.headers.get("x-service-token") ?? "";
  if (token === "" || token !== process.env.AGENT_SERVICE_TOKEN) {
    return respondWith({ ok: false, error: API_ERROR.UNAUTHORIZED });
  }
  try {
    const positions = await listPositions();
    const parsed = internalPositionsSchema.safeParse({ positions });
    if (!parsed.success) {
      logger.error({ err: parsed.error }, "职位清单载荷偏离契约");
      return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
    }
    return respondWith({ ok: true, data: parsed.data });
  } catch (error) {
    logger.error({ err: error }, "职位清单查询失败");
    return respondWith({ ok: false, error: API_ERROR.LOAD_FAILED });
  }
}
