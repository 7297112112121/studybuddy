/** 单计划端点:改名(PUT)与删除(DELETE)共用同一契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import {
  deletePlan,
  renamePlan,
} from "@/feature/plan/application/usecases/service";
import {
  planDeleteQuerySchema,
  planRenameInputSchema,
} from "@/feature/plan/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 重命名指定计划;未命中或非本人按未找到(NOT_FOUND)归一。 */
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
    planRenameInputSchema,
    (userId, input) => renamePlan(userId, id, input),
  );
  return respondWith(result);
}

/** 删除指定计划;成员日程归属解除但条目零删除。AI 通道经查询参数携带
 *  确认请求 id(携 id 时强制校验确认标记,BR-5;不带则走页面既有口径)。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const query = planDeleteQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  const confirmRequestId = query.success
    ? query.data.confirmRequestId
    : undefined;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deletePlan(userId, id, { confirmRequestId }),
  );
  return respondWith(result);
}
