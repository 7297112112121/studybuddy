/** 单条日历条目端点:改(PUT)与删(DELETE)共用同一契约切面。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { deleteEntry, updateEntry } from "@/feature/calendar/application/usecases/service";
import { calendarEntryInputSchema } from "@/validation/calendar";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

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

/** 删除指定条目;无请求体,无入参占位直通契约切面。 */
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
