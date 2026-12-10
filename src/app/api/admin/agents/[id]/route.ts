/** admin 域单条 agent 端点:更新(PATCH)走管理员契约变体;删除(DELETE)
 *  已随 AXY-29 收敛移除——平台角色实例的存在性由 python 服务启动装配
 *  决定(代码定义清单为真源),管理面不再提供删除入口(AXY-29 proposal
 *  BR-01);模型绑定(业务裁决:保存必填)随写链 upsert。 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { adminUpdateAgent } from "@/share/ai/agent-client";
import { upsertAgentModelBinding } from "@/feature/model-config/application/usecases/service";
import { adminAgentUpdateSchema } from "@/feature/admin/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 更新指定 agent;agent 不存在按 AI 域缺失码归一(AGENT_MISSING)。 */
export async function PATCH(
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
    adminAgentUpdateSchema,
    async (_userId, input) => {
      const view = await adminUpdateAgent(id, input, cookie);
      await upsertAgentModelBinding(id, input.modelConfigId);
      return view;
    },
  );
  return respondWith(result);
}
