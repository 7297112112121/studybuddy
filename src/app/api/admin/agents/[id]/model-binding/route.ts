/**
 * admin 域 agent 模型绑定端点:预定义实例白名单换绑唯一通道
 * (AXY-50,BR-03);普通实例不走此端点(继续既有 PATCH 整表单链)。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { updatePresetAgentModelBinding } from "@/feature/preset-agent/application/usecases/service";
import { presetAgentModelBindingUpdateSchema } from "@/feature/preset-agent/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 模型绑定换绑写端点:登记表校验属主与预定义身份后更新绑定表。 */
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
    presetAgentModelBindingUpdateSchema,
    (userId, input) =>
      updatePresetAgentModelBinding({
        agentId: id,
        modelConfigId: input.modelConfigId,
        userId,
      }),
  );
  return respondWith(result);
}
