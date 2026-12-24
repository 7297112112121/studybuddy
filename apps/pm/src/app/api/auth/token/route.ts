/** CLI 令牌签发端点(ITEM-3,D-03):会话认证,生成即覆盖,明文仅响应一次。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { issueToken } from "@/feature/auth";

export async function POST(request: Request): Promise<Response> {
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => issueToken(userId),
  );
  return respondWith(result);
}
