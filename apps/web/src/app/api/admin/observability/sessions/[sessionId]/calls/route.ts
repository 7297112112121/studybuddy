/**
 * 管理员观测会话内模型调用记录读端点:会话摘要与按序号升序的完整上下文
 * 调用记录。
 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withAdminApiContract,
} from "@/app/api/contract";
import { getObservabilitySessionCalls } from "@/feature/observability/application/usecases/queries";

export async function GET(
  request: Request,
  context: { params: Promise<{ sessionId: string }> },
): Promise<Response> {
  const { sessionId } = await context.params;
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => getObservabilitySessionCalls(sessionId),
  );
  return respondWith(result);
}
