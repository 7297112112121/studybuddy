/**
 * admin 投送规则启停端点(AC-1/AC-4):启用/停用唯一转换通道,前端风险
 * 确认弹窗后的动作(BR-3)。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { setDispatchRuleEnabled } from "@/feature/dispatch/application/usecases/service";
import { dispatchRuleEnabledSchema } from "@/feature/dispatch/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 启用/停用指定投送规则(写端点成功无载荷)。 */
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
  const result = await withAdminApiContract(
    request,
    body,
    dispatchRuleEnabledSchema,
    async (_userId, input) => {
      await setDispatchRuleEnabled(id, input.enabled);
    },
  );
  return respondWith(result);
}
