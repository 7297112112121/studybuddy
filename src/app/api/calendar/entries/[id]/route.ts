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
import {
  calendarEntryDeleteQuerySchema,
  calendarEntryInputSchema,
} from "@/feature/calendar/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 更新指定条目;条目不存在或不属于该用户按未找到(NOT_FOUND)归一。 */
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
    calendarEntryInputSchema,
    (userId, input) => updateEntry(userId, id, input),
  );
  return respondWith(result);
}

/**
 * 删除指定条目;无请求体,无入参占位直通契约切面。AI 通道经查询参数
 * 携带确认请求 id(未经确认不删除,BR-3);页面通道不携带走既有口径。
 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const query = calendarEntryDeleteQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const confirmRequestId = query.success
    ? query.data.confirmRequestId
    : undefined;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteEntry(userId, id, { confirmRequestId }),
  );
  return respondWith(result);
}
