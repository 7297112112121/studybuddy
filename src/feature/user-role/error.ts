/**
 * 用户角色域错误码登记:引用缺失语义与 HTTP 状态同处登记,判定处引用
 * 常量而非裸字面量;技术报错不在此登记,由统一接口契约切面归一兜底码。
 */
export const USER_ROLE_ERROR = {
  // 创建引用的职位不存在或已删除
  POSITION_MISSING: "USER_ROLE_POSITION_MISSING",
} as const;

export type UserRoleErrorCode =
  (typeof USER_ROLE_ERROR)[keyof typeof USER_ROLE_ERROR];

/** 用户角色域错误码 → HTTP 状态(仅传输语义)。 */
export const USER_ROLE_ERROR_STATUS: Record<UserRoleErrorCode, number> = {
  [USER_ROLE_ERROR.POSITION_MISSING]: 404,
};
