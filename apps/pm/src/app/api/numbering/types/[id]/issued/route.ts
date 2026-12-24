/** 占用列表读端点:GET 某类型已发编号(AC-4),软删类型记录保留只读。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { listIssuedNumbers } from "@/feature/numbering/application/usecases/queries";

type RouteContext = { params: Promise<{ id: string }> };

/** 占用列表读端点:issuedAt 升序占用视图。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => listIssuedNumbers(userId, id),
  );
  return respondWith(result);
}
