/**
 * 管理员观测模型用量汇总读端点:当前 30 天留存范围内按来源、按模型
 * 两组用量汇总。
 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withAdminApiContract,
} from "@/app/api/contract";
import { getObservabilityUsageSummary } from "@/feature/observability/application/usecases/queries";

export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => getObservabilityUsageSummary(),
  );
  return respondWith(result);
}
