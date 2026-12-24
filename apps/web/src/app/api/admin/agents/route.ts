/**
 * admin 域 agent 集合端点:列表(GET)与创建(POST)走管理员契约变体。
 * (AXY-31:创建通道恢复——agent 创建收归管理面板,启动装配退役。)
 */
import { adminListAgents } from "@/share/ai/agent-client";
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { listAgentModelBindings } from "@/feature/model-config/application/usecases/queries";
import { listPresetRegistryEntries } from "@/feature/preset-agent/application/usecases/queries";
import { parsePresetRegistry } from "@/feature/preset-agent/domain/preset-registry";
import { isPresetDefinitionInSync } from "@/feature/preset-agent/domain/preset-update";
import { createAdminAgent } from "@/feature/admin/application/usecases/service";
import { adminAgentCreateSchema } from "@/feature/admin/validation";

/** agent 列表读端点:agent 清单(含系统提示词)合并模型绑定与
 *  发布状态,管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      const [agents, bindings, publishStates, presetEntries] =
        await Promise.all([
          adminListAgents(cookie),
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
      const entryByAgentId = new Map(
        presetEntries.map((entry) => [entry.agentId, entry]),
      );
      const definitionByPresetId = new Map(
        parsePresetRegistry().presets.map((preset) => [
          preset.presetId,
          preset,
        ]),
      );
      return agents.map((agent) => {
        const presetEntry = entryByAgentId.get(agent.id);
        const definition = presetEntry
          ? definitionByPresetId.get(presetEntry.presetId)
          : undefined;
        return {
          ...agent,
          modelConfigId: bindingMap.get(agent.id),
          // 缺行一律按未发布处理(AXY-31 语义反转,默认不可见)
          published: publishMap.get(agent.id) ?? false,
          // AXY-50 来源登记合并:在册即预定义实例(前端展示徽标与分组)
          isPreset: presetEntry !== undefined,
          // AXY-57 记忆开关在 Next 侧合并;AXY-65 预定义实例同回持久值,缺行 false
          memoryEnabled: memoryMap.get(agent.id) ?? false,
          // AXY-66 更新判定合并:定义条目缺失/一致回落 false
          presetUpdateAvailable:
            definition !== undefined &&
            !isPresetDefinitionInSync(definition, {
              name: agent.name,
              systemPrompt: agent.systemPrompt,
              chatConfig: agent.chatConfig,
            }),
        };
      });
    },
  );
  return respondWith(result);
}

/** agent 创建写端点(AXY-31):一步填全(可选字段留空走框架出厂默认),
 *  默认未发布(BR-2),回新 agent id。 */
export async function POST(request: Request): Promise<Response> {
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
    adminAgentCreateSchema,
    (_userId, input) => createAdminAgent(input, cookie),
  );
  return respondWith(result);
}
