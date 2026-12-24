/**
 * 上次打开指针端点:指针写(PUT)经同一契约切面;指向份不存在或非本人由
 * 用例归一未找到(NOT_FOUND),空指针即清除。
 */
import { respondWith, withSessionApiContract } from "@/app/api/contract";
import { updateLastOpenedCode } from "@/feature/classroom/application/usecases/service";
import { lastOpenedCodeInputSchema } from "@/feature/classroom/validation";

/** 指针写端点:整体覆盖写入(可空指针),成功无载荷。 */
export async function PUT(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withSessionApiContract(
    request,
    body,
    lastOpenedCodeInputSchema,
    (userId, input) => updateLastOpenedCode(userId, input.codeId),
  );
  return respondWith(result);
}
