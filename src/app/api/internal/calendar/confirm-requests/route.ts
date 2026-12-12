/**
 * 日程删除确认请求创建内部端点(AC-3,S-03①):python 删除工具发起段
 * 经 service-token 创建确认请求(校验条目存在且属当前会话用户,生成
 * requestId 落 Redis TTL);卡片载荷由 python 转 CUSTOM 事件呈现。服务级
 * 令牌守卫同 tool-assembly;usecase 为设计骨架,实现归实现波次。
 */
import { respondWith } from "@/app/api/contract";
import { API_ERROR, ApiError } from "@/config/error";
import { logger } from "@/config/logger";
import { createConfirmRequest } from "@/feature/calendar/application/usecases/confirm";
import { calendarConfirmRequestCreateSchema } from "@/feature/calendar/validation";

/** 确认请求创建端点:service-token 守卫后透传确认 usecase(条目归属
 *  校验在 usecase 内,业务码按边界翻译原样呈现)。 */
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
  const parsed = calendarConfirmRequestCreateSchema.safeParse(body);
  if (!parsed.success) {
    return respondWith({
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: {},
    });
  }
  // 创建段透传确认 usecase(条目归属校验在 usecase 内)
  try {
    const view = await createConfirmRequest(
      parsed.data.userId,
      parsed.data.entryId,
    );
    return respondWith({ ok: true, data: view });
  } catch (error) {
    if (error instanceof ApiError) {
      return respondWith({
        ok: false,
        error: error.code as typeof API_ERROR.NOT_FOUND,
      });
    }
    logger.error({ err: error }, "确认请求创建失败");
    return respondWith({ ok: false, error: API_ERROR.SAVE_FAILED });
  }
}
