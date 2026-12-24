/** CLI 逐文件提交端点(ITEM-3,D-02):token 认证变体,复用既有写链语义。 */
import { respondWith, withTokenApiContract } from "@/app/api/contract";
import { commitFile, syncCommitInputSchema } from "@/feature/content";

export async function POST(request: Request): Promise<Response> {
  const result = await withTokenApiContract(
    request,
    await request.json().catch(() => undefined),
    syncCommitInputSchema,
    (userId, input) => commitFile(userId, input),
  );
  return respondWith(result);
}
