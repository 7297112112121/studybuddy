/**
 * 模型调用快照内部写端点:agent-service 采集链路经 x-service-token 上报;
 * 服务级令牌自守卫,无会话语义。
 */
import { respondWith } from "@/app/api/contract";
import { API_ERROR } from "@/config/error";
import { logger } from "@/config/logger";
import { recordModelCall } from "@/feature/observability/application/usecases/service";
import { modelCallSnapshotSchema } from "@/feature/observability/validation";

export async function POST(request: Request): Promise<Response> {
  const token = request.headers.get("x-service-token") ?? "";
  if (token === "" || token !== process.env.AGENT_SERVICE_TOKEN) {
    return respondWith({ ok: false, error: API_ERROR.UNAUTHORIZED });
  }
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const parsed = modelCallSnapshotSchema.safeParse(body);
  if (!parsed.success) {
    return respondWith({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
  }
  try {
    await recordModelCall(parsed.data);
    return respondWith({ ok: true, data: undefined });
  } catch (error) {
    logger.error({ err: error }, "模型调用快照写入失败");
    return respondWith({ ok: false, error: API_ERROR.SAVE_FAILED });
  }
}
