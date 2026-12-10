/**
 * admin 域 agent 集合端点:列表(GET)走管理员契约变体;创建(POST)
 * 已随 AXY-29 收敛移除——平台角色实例由 python 服务启动装配(代码定义
 * 清单为真源),管理面不再提供创建入口(AXY-29 proposal BR-01)。
 */
import { adminListAgents } from "@/share/ai/agent-client";
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { listAgentPublishStates } from "@/feature/agent-publish/application/usecases/queries";
import { listAgentModelBindings } from "@/feature/model-config/application/usecases/queries";

/** agent 列表读端点:平台 agent 清单(含系统提示词)合并模型绑定与
 *  发布状态,管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      const [agents, bindings, publishStates] = await Promise.all([
        adminListAgents(cookie),
        listAgentModelBindings(),
        listAgentPublishStates(),
      ]);
      const bindingMap = new Map(
        bindings.map((binding) => [binding.agentId, binding.modelConfigId]),
      );
      const publishMap = new Map(
        publishStates.map((state) => [state.agentId, state.published]),
      );
      return agents.map((agent) => ({
        ...agent,
        modelConfigId: bindingMap.get(agent.id),
        // 缺行视为已发布(存量兜底)
        published: publishMap.get(agent.id) ?? true,
      }));
    },
  );
  return respondWith(result);
}
