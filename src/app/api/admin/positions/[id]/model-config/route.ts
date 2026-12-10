/**
 * 职位模型绑定端点:绑定设置/解绑(PUT,null 即解除绑定),管理员变体
 * 契约切面。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { setPositionModelConfig } from "@/feature/position/application/usecases/service";
import { positionModelConfigSetSchema } from "@/feature/position/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 设置指定职位的模型绑定;职位或模型配置不存在按未找到(NOT_FOUND)归一。 */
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
    positionModelConfigSetSchema,
    (operatorId, input) =>
      setPositionModelConfig(id, input.modelConfigId, operatorId),
  );
  return respondWith(result);
}
