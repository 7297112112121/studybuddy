/** 单条日历条目端点:改(PUT)与删(DELETE)共用同一契约切面。 */
import {
  respondWith,
  withSessionApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import {
  deleteEntry,
  updateEntry,
} from "@/feature/calendar/application/usecases/service";
import { getCalendarEntry } from "@/feature/calendar/application/usecases/queries";
import { calendarEntryUpdateInputSchema } from "@/feature/calendar/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 读指定条目(删除工具取规范名称与存在性校验);未命中或非本人按未找到
 *  (NOT_FOUND)归一。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    {},
    NO_INPUT_SCHEMA,
    (userId) => getCalendarEntry(userId, id),
  );
  return respondWith(result);
}

/** 更新指定条目;条目不存在或不属于该用户按未找到(NOT_FOUND)归一。
 *  更新通道仅承载条目自身字段与定序值,不承载归属变更。 */
export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    calendarEntryUpdateInputSchema,
    (userId, input) => updateEntry(userId, id, input),
  );
  return respondWith(result);
}

/** 删除指定条目;无请求体,无入参占位直通契约切面(AI 删除确认证据由
 *  agent-service 删除工具经 AskUser 校验,页面通道走 AlertDialog)。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteEntry(userId, id),
  );
  return respondWith(result);
}
