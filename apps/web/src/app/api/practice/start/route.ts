/** 开始练习写端点:开/续/重置单行进度,成功载荷为进度视图。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { startPractice } from "@/feature/practice/application/usecases/service";
import { practiceStartInputSchema } from "@/feature/practice/validation";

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
    practiceStartInputSchema,
    (userId, input) => startPractice(userId, input),
  );
  return respondWith(result);
}
