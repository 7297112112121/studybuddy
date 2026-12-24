/** 跳题写端点:进度行 skipped 追加,成功无载荷。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { skipQuestion } from "@/feature/practice/application/usecases/service";
import { practiceSkipInputSchema } from "@/feature/practice/validation";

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
    practiceSkipInputSchema,
    (userId, input) => skipQuestion(userId, input),
  );
  return respondWith(result);
}
