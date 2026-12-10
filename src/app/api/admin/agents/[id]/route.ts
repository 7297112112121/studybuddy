/** admin 域单条 agent 端点:更新(PATCH)与删除(DELETE)走管理员契约变体;
 *  模型绑定(业务裁决:保存必填)随写链 upsert,删除时清模型绑定与发布
 *  状态残留。 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { adminDeleteAgent, adminUpdateAgent } from "@/ai/agent-client";
import { deleteAgentPublishState } from "@/feature/agent-publish/application/usecases/service";
import {
  deleteAgentModelBinding,
  upsertAgentModelBinding,
} from "@/feature/model-config/application/usecases/service";
import { adminAgentUpdateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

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

/** 删除指定 agent;无请求体,无入参占位直通契约切面;python 侧级联删其
 *  会话,Next 侧清模型绑定与发布状态残留。 */
export async function DELETE(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { id } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      await adminDeleteAgent(id, cookie);
      await deleteAgentModelBinding(id);
      await deleteAgentPublishState(id);
    },
  );
  return respondWith(result);
}
