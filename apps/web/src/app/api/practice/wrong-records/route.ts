/** 错题清单读端点:?page= 分页读本人错题(只读快照回看,BR-01/BR-04)。 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { listWrongRecords } from "@/feature/practice/application/usecases/queries";
import { practiceWrongBookQuerySchema } from "@/feature/practice/validation";

export async function GET(request: Request): Promise<Response> {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const result = await withSessionApiContract(
    request,
    query,
    practiceWrongBookQuerySchema,
    (userId, q) => listWrongRecords(userId, q),
  );
  return respondWith(result);
}
