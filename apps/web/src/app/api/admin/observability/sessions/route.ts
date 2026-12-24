/**
 * 管理员观测会话列表读端点:全部用户会话摘要(来源/用户/最近时间)。
 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withAdminApiContract,
} from "@/app/api/contract";
import { listObservabilitySessions } from "@/feature/observability/application/usecases/queries";

export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listObservabilitySessions(),
  );
  return respondWith(result);
}
