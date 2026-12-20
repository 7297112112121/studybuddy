/** admin 域单条 agent 端点:更新(PATCH)与删除(DELETE)走管理员契约变体。
 *  (AXY-31:删除通道恢复——框架级联删全部会话,Next 侧行随链清理(BR-6);
 *  模型绑定(业务裁决:保存必填)随写链 upsert。) */
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { adminUpdateAgent } from "@/share/ai/agent-client";
import { setAgentMemoryEnabled } from "@/feature/agent-publish/application/usecases/service";
import { upsertAgentModelBinding } from "@/feature/model-config/application/usecases/service";
import { deleteAdminAgent } from "@/feature/admin/application/usecases/service";
import { isPresetInstance } from "@/feature/preset-agent/application/usecases/queries";
import { PRESET_ERROR } from "@/feature/preset-agent/error";
import { ApiError } from "@/config/error";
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
    async (userId, input) => {
      // AXY-50 防御臂(BR-03 双保险前半):预定义实例不可整表单修改,
      // 白名单唯一变更通道是 model-binding 端点;拦截先行框架未动
      if (await isPresetInstance(id)) {
        throw new ApiError(PRESET_ERROR.PRESET_IMMUTABLE);
      }
      const view = await adminUpdateAgent(id, input, cookie);
      await upsertAgentModelBinding(id, input.modelConfigId);
      if (input.memoryEnabled !== undefined) {
        await setAgentMemoryEnabled(id, input.memoryEnabled, userId);
      }
      return input.memoryEnabled === undefined
        ? view
        : { ...view, memoryEnabled: input.memoryEnabled };
    },
  );
  return respondWith(result);
}

/** 删除指定 agent(AXY-31):框架级联删除 + Next 侧行清理(BR-6);
 *  不存在/重复删除归一缺失码(S-8)。 */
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
    (_userId) => deleteAdminAgent(id, cookie),
  );
  return respondWith(result);
}
