/** 单计划端点:改名(PUT)与删除(DELETE)共用同一契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import {
  deletePlan,
  getPlan,
  renamePlan,
} from "@/feature/plan/application/usecases/service";
import { planRenameInputSchema } from "@/feature/plan/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 读指定计划(删除工具取规范名称与存在性校验);未命中或非本人按未找到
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
    (userId) => getPlan(userId, id),
  );
  return respondWith(result);
}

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

/** 删除指定计划;成员日程归属解除但条目零删除(AI 删除确认证据由
 *  agent-service 删除工具经 AskUser 校验,页面通道走既有二次确认)。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deletePlan(userId, id),
  );
  return respondWith(result);
}
