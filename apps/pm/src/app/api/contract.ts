/**
 * 统一接口契约切面(PM):会话守卫、入参复验与错误翻译均为切面能力;
 * 响应体契约单一来源在 @/config/error。与 apps/web 同源同语义,
 * PM 期裁剪为有会话/无会话两变体(无 admin 变体,C-06 同权限)。
 */
import { NextResponse } from "next/server";

import { z } from "zod";

import {
  getCurrentSession,
  verifyToken,
  type PmAuthSession,
} from "@/feature/auth";
import { AUTH_ERROR_STATUS } from "@/feature/auth/error";
import { logger } from "@/config/logger";
import {
  API_ERROR,
  API_ERROR_STATUS,
  ApiError,
  toFieldErrors,
  type ApiErrorCode,
  type ApiResult,
} from "@/config/error";
import type { AuthErrorCode } from "@/feature/auth/error";
import type { ContentErrorCode } from "@/feature/content/error";
import { CONTENT_ERROR_STATUS } from "@/feature/content/error";
import type { NumberingErrorCode } from "@/feature/numbering/error";
import { NUMBERING_ERROR_STATUS } from "@/feature/numbering/error";

/** 端点方向:决定技术报错兜底码——读归加载失败,写归保存失败。 */
type ContractDirection = "read" | "write";

/** 无入参占位:写端点无请求体、读端点无查询参数时过契约内核。 */
export const NO_INPUT_SCHEMA = z.any();

/** 方向由请求方法推导:读端点(GET)归读,其余方法归写。 */
function directionFromRequest(request: Request): ContractDirection {
  return request.method === "GET" ? "read" : "write";
}

/** 统一接口错误码全集:公共技术码 + PM 三域码。 */
type ContractErrorCode =
  ApiErrorCode | AuthErrorCode | ContentErrorCode | NumberingErrorCode;

function fallbackCode(
  direction: ContractDirection,
): Exclude<ApiErrorCode, typeof API_ERROR.INVALID_INPUT> {
  return direction === "read" ? API_ERROR.LOAD_FAILED : API_ERROR.SAVE_FAILED;
}

/** 技术报错留痕:msg 只描述故障事件本身,归一定位信息进结构化字段。 */
function logUnexpectedError(
  error: unknown,
  direction: ContractDirection,
  stage: "session" | "operation",
): void {
  logger.error({ err: error, direction, stage }, "统一接口捕获未预期异常");
}

/**
 * 在接口契约内执行业务操作(有会话):会话由切面内经 getCurrentSession 取得,
 * 无有效会话归一未授权;入参未过 schema 归一输入无效并携带字段级错误;
 * 业务侧契约化错误(ApiError)按错误码归一,其余异常留痕后按方向归一兜底码。
 */
export async function withSessionApiContract<TInput, TData>(
  request: Request,
  input: unknown,
  schema: z.ZodType<TInput>,
  operation: (userId: string, input: TInput) => Promise<TData>,
): Promise<ApiResult<TData, ContractErrorCode>> {
  const direction = directionFromRequest(request);
  let session: PmAuthSession | null;
  try {
    session = await getCurrentSession(request);
  } catch (error) {
    logUnexpectedError(error, direction, "session");
    return { ok: false, error: fallbackCode(direction) };
  }
  if (!session) {
    return { ok: false, error: API_ERROR.UNAUTHORIZED };
  }
  const userId = session.user.id;
  return runContract(input, schema, direction, (data) =>
    operation(userId, data),
  );
}

/** 无会话公开变体:注册等预认证端点用,复验与错误翻译同一内核。 */
export function withSessionlessApiContract<TInput, TData>(
  request: Request,
  input: unknown,
  schema: z.ZodType<TInput>,
  operation: (input: TInput) => Promise<TData>,
): Promise<ApiResult<TData, ContractErrorCode>> {
  return runContract(input, schema, directionFromRequest(request), operation);
}

/** Bearer 令牌提取:MCP/CLI 通道唯一凭证形(Authorization: Bearer <token>)。 */
export function bearerFrom(request: Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) {
    return null;
  }
  const token = header.slice("Bearer ".length).trim();
  return token.length > 0 ? token : null;
}

/**
 * token 认证变体(ITEM-3,BR-05):CLI 端点用,与 cookie 会话并列第三变体。
 * Bearer 令牌经 verifyToken 换 userId,无效/缺失归一未授权;复验与错误翻译
 * 走同一契约内核,禁端点各自认证(A-2/C-01)。
 */
export async function withTokenApiContract<TInput, TData>(
  request: Request,
  input: unknown,
  schema: z.ZodType<TInput>,
  operation: (userId: string, input: TInput) => Promise<TData>,
): Promise<ApiResult<TData, ContractErrorCode>> {
  const direction = directionFromRequest(request);
  const bearer = bearerFrom(request);
  const userId = bearer ? await verifyToken(bearer) : null;
  if (!userId) {
    return { ok: false, error: API_ERROR.UNAUTHORIZED };
  }
  return runContract(input, schema, direction, (data) =>
    operation(userId, data),
  );
}

/** 契约内核:入参复验、执行与错误翻译,两变体共用。 */
async function runContract<TInput, TData>(
  input: unknown,
  schema: z.ZodType<TInput>,
  direction: ContractDirection,
  operation: (input: TInput) => Promise<TData>,
): Promise<ApiResult<TData, ContractErrorCode>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: API_ERROR.INVALID_INPUT,
      fieldErrors: toFieldErrors(parsed.error),
    };
  }
  try {
    const data = await operation(parsed.data);
    return { ok: true, data } as ApiResult<TData, ContractErrorCode>;
  } catch (error) {
    if (error instanceof ApiError) {
      const code = error.code;
      if (code === API_ERROR.INVALID_INPUT) {
        return {
          ok: false,
          error: API_ERROR.INVALID_INPUT,
          fieldErrors: error.fieldErrors ?? {},
        };
      }
      return { ok: false, error: code };
    }
    logUnexpectedError(error, direction, "operation");
    return { ok: false, error: fallbackCode(direction) };
  }
}

/** 契约结果编码为 JSON 响应;判别以 body 为准,状态码仅传输语义。 */
export function respondWith<TError extends ContractErrorCode>(
  result: ApiResult<unknown, TError>,
): Response {
  return NextResponse.json(result, {
    status: result.ok ? 200 : ERROR_STATUS[result.error],
  });
}

/** 错误码 → HTTP 状态合并点:新增码未补状态即编译报错。 */
const ERROR_STATUS: Record<ContractErrorCode, number> = {
  ...API_ERROR_STATUS,
  ...AUTH_ERROR_STATUS,
  ...CONTENT_ERROR_STATUS,
  ...NUMBERING_ERROR_STATUS,
};
