/** 导出端点:BR-03 全量快照写服务器导出区,失败留旧快照。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { exportAll } from "@/feature/content/application/usecases/service";

export async function POST(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => exportAll(userId),
  );
  return respondWith(result);
}
