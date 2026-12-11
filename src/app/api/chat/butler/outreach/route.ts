/**
 * 管家触达端点(AXY-30):触发(POST,无入参,编排结果以 action 枚举
 * 承载)与未读查询(GET)。前端对结果全静默(BR-08),意外异常归统一
 * 契约切面兜底码。
 */
import {
  respondWith,
  withSessionApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import {
  getButlerOutreachUnread,
  triggerButlerOutreach,
} from "@/feature/butler-outreach/application/usecases/service";

/** 写端点:触发管家主动开口编排(登录后首次进入挂点,BR-01)。 */
export async function POST(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    (userId) => triggerButlerOutreach(userId, cookie),
  );
  return respondWith(result);
}

/** 读端点:未读判定(hasUnread + 管家 agentId,前端管家行定位用)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    (userId) => getButlerOutreachUnread(userId),
  );
  return respondWith(result);
}
