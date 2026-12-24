/**
 * admin 批改业务绑定端点(AXY-51):平台级单行读/写,绑定与切换的唯一
 * 转换通道(确认弹窗为前端交互,服务端单行 upsert 幂等可重入)。
 */
import {
  respondWith,
  withAdminApiContract,
  NO_INPUT_SCHEMA,
} from "@/app/api/contract";
import {
  readGradingBindingView,
  setGradingBinding,
} from "@/feature/agent-publish/application/usecases/service";
import { gradingBindingUpdateSchema } from "@/feature/agent-publish/validation";

/** 绑定读端点:绑定状态视图(失效运行时推定)与全平台已发布可选清单。 */
export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => readGradingBindingView(cookie),
  );
  return respondWith(result);
}

/** 绑定写端点:首次绑定与切换同通道(单行 upsert),成功回刷新后视图。 */
export async function PUT(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    gradingBindingUpdateSchema,
    (userId, input) =>
      setGradingBinding({
        agentId: input.agentId,
        operatorId: userId,
        cookie,
      }),
  );
  return respondWith(result);
}
