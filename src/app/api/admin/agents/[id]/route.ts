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
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { upsertAgentModelBinding } from "@/feature/model-config/application/usecases/service";
import { listAgentModelBindings } from "@/feature/model-config/application/usecases/queries";
import { deleteAdminAgent } from "@/feature/admin/application/usecases/service";
import { listPresetRegistryEntries } from "@/feature/preset-agent/application/usecases/queries";
import { parsePresetRegistry } from "@/feature/preset-agent/domain/preset-registry";
import { isPresetDefinitionInSync } from "@/feature/preset-agent/domain/preset-update";
import { logger } from "@/config/logger";
import { adminAgentUpdateSchema } from "@/feature/admin/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** 更新指定 agent;agent 不存在按 AI 域缺失码归一(AGENT_MISSING)。
 *  AXY-65:预定义实例与普通实例同走整表单更新,回执合并来源身份、
 *  模型绑定、发布与记忆开关状态以保持分组与回显一致。 */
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
      const view = await adminUpdateAgent(id, input, cookie);
      await upsertAgentModelBinding(id, input.modelConfigId);
      if (input.memoryEnabled !== undefined) {
        await setAgentMemoryEnabled(id, input.memoryEnabled, userId);
      }
      const [bindings, publishStates, presetEntries] = await Promise.all([
        listAgentModelBindings(),
        listAgentPublishStates(),
        listPresetRegistryEntries(),
      ]);
      const bindingMap = new Map(
        bindings.map((binding) => [binding.agentId, binding.modelConfigId]),
      );
      const publishMap = new Map(
        publishStates.map((state) => [state.agentId, state.published]),
      );
      const memoryMap = new Map(
        publishStates.map((state) => [
          state.agentId,
          state.memoryEnabled ?? false,
        ]),
      );
      const presetEntry = presetEntries.find((entry) => entry.agentId === id);
      const definition = presetEntry
        ? parsePresetRegistry().presets.find(
            (preset) => preset.presetId === presetEntry.presetId,
          )
        : undefined;
      logger.info(
        {
          agentId: id,
          operatorId: userId,
          ...(presetEntry ? { presetId: presetEntry.presetId } : {}),
          changedFields: Object.keys(input),
        },
        "管理员更新 agent 配置",
      );
      return {
        ...view,
        modelConfigId: bindingMap.get(id) ?? input.modelConfigId,
        published: publishMap.get(id) ?? false,
        isPreset: presetEntry !== undefined,
        memoryEnabled: input.memoryEnabled ?? memoryMap.get(id) ?? false,
        presetUpdateAvailable:
          definition !== undefined &&
          !isPresetDefinitionInSync(definition, {
            name: view.name,
            systemPrompt: view.systemPrompt,
            chatConfig: view.chatConfig,
          }),
      };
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
