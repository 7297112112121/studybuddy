/**
 * admin 域凭据类型集合端点:官方凭据类型注册表透传(GET /credential/
 * schemas 映射),管理端模型配置表单的类型下拉数据源;管理员契约变体。
 */
import { adminListCredentialTypes } from "@/ai/agent-client";
import { respondWith, withAdminApiContract } from "@/app/api/contract";
import { NO_INPUT_SCHEMA } from "@/validation/contract";

/** 凭据类型清单读端点:官方注册表类型与展示名。 */
export async function GET(request: Request): Promise<Response> {
  const cookie = request.headers.get("cookie") ?? "";
  const result = await withAdminApiContract(
    request,
    null,
    NO_INPUT_SCHEMA,
    () => adminListCredentialTypes(cookie),
  );
  return respondWith(result);
}
