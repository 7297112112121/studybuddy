/** 注册端点(无会话公开变体):BR-04 账号上限校验。 */
import { respondWith, withSessionlessApiContract } from "@/app/api/contract";
import { registerAccount } from "@/feature/auth/application/usecases/service";
import { registerInputSchema } from "@/feature/auth/validation";

export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionlessApiContract(
    request,
    body,
    registerInputSchema,
    (input) => registerAccount(input),
  );
  return respondWith(result);
}
