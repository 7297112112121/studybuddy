/**
 * admin 域 agent 发布端点:发布/取消发布的唯一转换通道(风险弹窗确认
 * 为前端交互,服务端 upsert 写入幂等可重入)。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { setAgentPublishState } from "@/feature/agent-publish/application/usecases/service";
import { adminAgentPublishSchema } from "@/feature/agent-publish/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 发布状态写端点:body 携带目标发布态,重复提交幂等无效果。 */
export async function PUT(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    adminAgentPublishSchema,
    (userId, input) =>
      setAgentPublishState(id, input.published, userId, cookie),
  );
  return respondWith(result);
}
