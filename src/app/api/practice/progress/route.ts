/** 进度读端点:?subject=&chapter= 读本人当前练习进度(无记录为 null)。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { loadProgress } from "@/feature/practice/application/usecases/queries";
import { practiceProgressQuerySchema } from "@/feature/practice/validation";

export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    practiceProgressQuerySchema,
    (userId, q) => loadProgress(userId, q),
  );
  return respondWith(result);
}
