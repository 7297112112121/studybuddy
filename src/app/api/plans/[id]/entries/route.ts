/** 计划成员集合端点:读(GET 线性视图)与写(POST 收纳)共用同一契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import {
  collectEntry,
  listPlanEntries,
} from "@/feature/plan/application/usecases/service";
import { planCollectInputSchema } from "@/feature/plan/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 计划成员读端点:返回计划头(含派生起止)与排序定型后的成员集合。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => listPlanEntries(userId, id),
  );
  return respondWith(result);
}

/** 计划成员写端点:收纳本人无计划日程入计划(拒绝换绑,归属变更唯一通道之一)。 */
export async function POST(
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
    planCollectInputSchema,
    (userId, input) => collectEntry(userId, id, input.entryId),
  );
  return respondWith(result);
}
