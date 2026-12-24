/**
 * 认证域统一接口端点词汇:注册端点(POST /api/auth/register)的请求体组装
 * 与契约结果类型;登录/登出走 Better Auth 托管端点(authClient),不经统一
 * 接口,不在收编范围。
 */
import { requestContractResult } from "@/share/api/contract";
import { USERNAME_ALREADY_REGISTERED } from "@/feature/auth/error";
import type { ApiErrorCode, ApiResult } from "@/config/error";
import { API_ROUTES } from "@/config/routes";
import type { RegisterFormInput } from "@/feature/auth/validation";

/** 注册端点契约结果:公共技术码之外含认证域码(账户名已存在)。 */
export type RegisterApiResult = ApiResult<
  undefined,
  ApiErrorCode | typeof USERNAME_ALREADY_REGISTERED
>;

/** 注册端点:请求体与注册表单 schema(registerFormSchema)同形,调用侧已过提交门,此处不重复校验。 */
export function registerAccount(
  input: RegisterFormInput,
): Promise<RegisterApiResult> {
  return requestContractResult(API_ROUTES.authRegister, {
    method: "POST",
    body: JSON.stringify(input),
  });
}
