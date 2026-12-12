/**
 * 日程删除确认端点(AC-3,S-03②):用户点击确认卡片后标记确认——
 * 本人会话校验 + 确认标记写入(Redis TTL 当轮有效,BR-4);AI 删除
 * 执行段经 DELETE 查询参数校验同一标记(BR-3)。处理体为骨架占位,
 * 行为接续归实现波次。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { markConfirmConfirmed } from "@/feature/calendar/application/usecases/confirm";
import { calendarConfirmDeleteSchema } from "@/feature/calendar/validation";

/** 确认标记写端点:本人会话校验后透传标记 usecase(成功回执 confirmed)。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    calendarConfirmDeleteSchema,
    async (userId, input) => {
      await markConfirmConfirmed(userId, input.requestId);
      return { confirmed: true };
    },
  );
  return respondWith(result);
}
