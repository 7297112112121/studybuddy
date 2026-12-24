/** 提交作答写端点:服务端复核判定+单事务落定,成功载荷为判定结果。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { submitAnswer } from "@/feature/practice/application/usecases/service";
import { practiceAnswerInputSchema } from "@/feature/practice/validation";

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
    practiceAnswerInputSchema,
    (userId, input) => submitAnswer(userId, input),
  );
  return respondWith(result);
}
