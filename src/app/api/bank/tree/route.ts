/** 题库分组索引端点:读(GET)走会话契约切面。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { loadBankTree } from "@/feature/bank/application/usecases/queries";

/** 分组索引读端点:按科目/章节聚合作者本人题目计数,无查询参数。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => loadBankTree(userId),
  );
  return respondWith(result);
}
