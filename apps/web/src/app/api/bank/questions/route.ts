/** 题目集合端点:读(GET)与写(POST,出题整批入库)共用同一契约切面。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { listChapterQuestions } from "@/feature/bank/application/usecases/queries";
import { createQuestions } from "@/feature/bank/application/usecases/service";
import {
  bankQuestionsCreateInputSchema,
  bankQuestionsQuerySchema,
} from "@/feature/bank/validation";

/** 章节题目读端点:?subject=&chapter= 读本人该章题目。 */
export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    bankQuestionsQuerySchema,
    async (userId, q) => listChapterQuestions(userId, q.subject, q.chapter),
  );
  return respondWith(result);
}

/** 出题入库写端点:整批原子入库,成功载荷为入库数量(AI 出题工具消费
 *  回执组装变更事件;页面通道不调用本端点)。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    bankQuestionsCreateInputSchema,
    (userId, input) => createQuestions(userId, input),
  );
  return respondWith(result);
}
