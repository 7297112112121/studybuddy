/** 认证域错误码(PM):BR-04 账号总数上限。 */
export const AUTH_ERROR = {
  /** 账号总数已达上限(≤3,BR-04) */
  ACCOUNT_LIMIT: "ACCOUNT_LIMIT",
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERROR;

export const AUTH_ERROR_STATUS: Record<AuthErrorCode, number> = {
  [AUTH_ERROR.ACCOUNT_LIMIT]: 409,
};

/** PG 协议错误码:唯一约束冲突(判定处引用常量,禁裸字面量)。 */
export const PG_UNIQUE_VIOLATION = "23505";
