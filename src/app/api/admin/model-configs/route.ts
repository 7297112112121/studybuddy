/**
 * admin 域模型配置集合端点:清单(GET)与创建(POST)走管理员契约变体;
 * 密钥写链转发 python 框架凭据端点(属主=当前管理员),配置行落 Next 库。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { createModelConfig } from "@/feature/model-config/application/usecases/service";
import { listModelConfigs } from "@/feature/model-config/application/usecases/queries";
import { modelConfigCreateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

/** 模型配置清单读端点:平台配置行(不含密钥),管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listModelConfigs(),
  );
  return respondWith(result);
}

/** 模型配置创建写端点:密钥入框架凭据存储,配置行落 Next 库。 */
export async function POST(request: Request): Promise<Response> {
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
    modelConfigCreateSchema,
    (userId, input) => createModelConfig(input, userId, cookie),
  );
  return respondWith(result);
}
