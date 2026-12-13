/** 计划成员单条端点:移出(DELETE)走契约切面,仅解除归属不删条目。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { removeEntry } from "@/feature/plan/application/usecases/service";

type RouteContext = { params: Promise<{ id: string; entryId: string }> };

/** 将指定日程移出计划,归属与定序值置空,条目保留。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id, entryId } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => removeEntry(userId, id, entryId),
  );
  return respondWith(result);
}
