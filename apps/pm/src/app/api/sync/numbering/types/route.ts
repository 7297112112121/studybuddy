/** CLI 编号类型列表端点:token 认证变体,取号前按 typeKey 定位与核对。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withTokenApiContract,
} from "@/app/api/contract";
import { listNumberingTypes } from "@/feature/numbering";

export async function GET(request: Request): Promise<Response> {
  const result = await withTokenApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => listNumberingTypes(userId),
  );
  return respondWith(result);
}
