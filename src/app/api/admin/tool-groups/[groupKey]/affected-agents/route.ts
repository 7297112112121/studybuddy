/**
 * admin 域工具组受影响 agent 端点(AC-6):组停用前反查绑定任一成员
 * 工具的 agent 清单(GET)走管理员契约变体,载荷供禁用确认弹窗。
 * 处理体为骨架占位。
 */
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { listToolGroupAffectedAgents } from "@/feature/tool/application/usecases/service";

type RouteContext = { params: Promise<{ groupKey: string }> };

/** 受影响 agent 清单读端点:骨架占位返回加载失败,实现波次接反查。 */
export async function GET(
  request: Request,
  context: RouteContext,
): Promise<Response> {
  const { groupKey } = await context.params;
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async () => listToolGroupAffectedAgents(groupKey, cookie),
  );
  return respondWith(result);
}
