/** 单题端点:删(DELETE)走会话契约切面;页面通道经 AlertDialog 二次
 *  确认后直删,题目不存在或不属于该账号按未找到(NOT_FOUND)归一。 */
import {
  NO_INPUT_SCHEMA,
  respondWith,
  withSessionApiContract,
} from "@/app/api/contract";
import { deleteQuestion } from "@/feature/bank/application/usecases/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await context.params;
  const result = await withSessionApiContract(
    request,
    undefined,
    NO_INPUT_SCHEMA,
    (userId) => deleteQuestion(userId, id),
  );
  return respondWith(result);
}
