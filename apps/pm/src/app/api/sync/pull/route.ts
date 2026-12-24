/** CLI 全量拉取端点(ITEM-3,D-01):token 认证变体,返回全部 active 聚合。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withTokenApiContract,
} from "@/app/api/contract";
import { listAllActive } from "@/feature/content";

export async function GET(request: Request): Promise<Response> {
  const result = await withTokenApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    () => listAllActive(),
  );
  return respondWith(result);
}
