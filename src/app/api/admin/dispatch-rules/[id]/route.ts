/**
 * admin 投送规则单条端点:更新(PATCH)与删除(DELETE)走管理员契约变体;
 * 删除幂等(重复删除归一未找到,S-7)。
 */
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import {
  deleteDispatchRule,
  updateDispatchRule,
} from "@/feature/dispatch/application/usecases/service";
import { dispatchRuleUpdateSchema } from "@/feature/dispatch/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 更新指定投送规则(部分更新语义)。 */
export async function PATCH(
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
  const result = await withAdminApiContract(
    request,
    body,
    dispatchRuleUpdateSchema,
    async (_userId, input) => updateDispatchRule(id, input),
  );
  return respondWith(result);
}

/** 删除指定投送规则。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      await deleteDispatchRule(id);
    },
  );
  return respondWith(result);
}
