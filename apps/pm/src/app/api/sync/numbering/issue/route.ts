/** CLI 取号端点(BR-02/BR-04):token 认证变体,按 typeKey 一号一取。 */
import { respondWith, withTokenApiContract } from "@/app/api/contract";
import {
  issueNumberByKey,
  numberingIssueByKeyInputSchema,
} from "@/feature/numbering";

export async function POST(request: Request): Promise<Response> {
  const result = await withTokenApiContract(
    request,
    await request.json().catch(() => undefined),
    numberingIssueByKeyInputSchema,
    (userId, input) => issueNumberByKey(userId, input),
  );
  return respondWith(result);
}
