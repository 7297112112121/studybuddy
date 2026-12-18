/**
 * admin 域预定义端点:清单读走管理员契约(定义文件 × 登记表合并视图,
 * AXY-50);文件异常经域内剔除归空态,不阻断(BR-06)。
 */
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import { listPresetAgents } from "@/feature/preset-agent/application/usecases/queries";

/** 预定义清单读端点:回当前管理员视角的合并视图(added/agentId)。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    async (userId) => ({ presets: await listPresetAgents(userId) }),
  );
  return respondWith(result);
}
