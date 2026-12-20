/** 推荐练习端点:读(GET)走会话契约切面,按账号取最近新增题目所在科目/章节。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { loadRecommendedPractice } from "@/feature/bank/application/usecases/queries";

/** 推荐练习读端点:无查询参数,题库为空返回 null。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => loadRecommendedPractice(userId),
  );
  return respondWith(result);
}
