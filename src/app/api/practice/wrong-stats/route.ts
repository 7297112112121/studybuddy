/** 章节错题分布读端点:无查询参数,读本人按章节错题计数(降序稳定排序,BR-02/BR-03)。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { aggregateWrongByChapter } from "@/feature/practice/application/usecases/queries";

export async function GET(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    {},
    NO_INPUT_SCHEMA,
    (userId) => aggregateWrongByChapter(userId),
  );
  return respondWith(result);
}
