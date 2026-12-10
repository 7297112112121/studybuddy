/**
 * admin 域工具集合端点:清单(GET)与 mcp 工具创建(POST)走管理员
 * 契约变体;密钥写链转发 python 框架凭据端点(属主=当前管理员),
 * 工具行落 Next 库(平台管控真源)。
 */
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { createMcpTool } from "@/feature/tool/application/usecases/service";
import { listTools } from "@/feature/tool/application/usecases/queries";
import { adminToolCreateSchema } from "@/validation/admin";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

/** 工具清单读端点:全量工具(分类、启用状态、连接配置),管理页取数用。 */
export async function GET(request: Request): Promise<Response> {
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => listTools(),
  );
  return respondWith(result);
}

/** mcp 工具创建写端点:默认禁用(业务裁决);凭据链延后见计划修正登记。 */
export async function POST(request: Request): Promise<Response> {
  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    body = null;
  }
  const result = await withAdminApiContract(
    request,
    body,
    adminToolCreateSchema,
    (userId, input) => createMcpTool(input, userId),
  );
  return respondWith(result);
}
