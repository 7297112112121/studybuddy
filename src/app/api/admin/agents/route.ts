/**
 * admin 域 agent 集合端点:列表(GET)与创建(POST)走管理员契约变体,
 * 写链转发 python agent-service 框架端点。
 */
import { adminCreateAgent, adminListAgents } from "@/ai/agent-client";
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { listAgentModelBindings } from "@/services/model-config/queries";
import { upsertAgentModelBinding } from "@/services/model-config/service";
import { adminAgentCreateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

/** agent 列表读端点:平台 agent 清单(含系统提示词)合并模型绑定,
 *  管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => {
      const [agents, bindings] = await Promise.all([
        adminListAgents(cookie),
        listAgentModelBindings(),
      ]);
      const bindingMap = new Map(
        bindings.map((binding) => [binding.agentId, binding.modelConfigId]),
      );
      return agents.map((agent) => ({
        ...agent,
        modelConfigId: bindingMap.get(agent.id),
      }));
    },
  );
  return respondWith(result);
}

/** agent 创建写端点:名称、系统提示词与框架配置入框架存储,模型绑定
 *  (业务裁决:保存必填)随创建落 Next 绑定表。 */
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
    async (_userId, input) => {
      const created = await adminCreateAgent(input, cookie);
      await upsertAgentModelBinding(created.id, input.modelConfigId);
      return created;
    },
  );
  return respondWith(result);
}
