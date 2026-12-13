/**
 * 文件作用:课堂域错误码——课堂代码名称唯一冲突的契约化错误登记
 * (域码+HTTP 状态映射同处登记,契约切面汇总引用)。
 */

/** 新建课堂代码名称与名下已有代码重复(忽略首尾空白后精确比较;库唯一约束并发兜底同归一此码,HTTP 409)。 */
export const CLASSROOM_CODE_NAME_DUPLICATE = "CLASSROOM_CODE_NAME_DUPLICATE";

/** PG 唯一约束冲突错误码(sqlstate 23505):service 层唯一冲突兜底判定引用。 */
export const PG_UNIQUE_VIOLATION_CODE = "23505";

/** 课堂域错误码 → HTTP 状态(仅传输语义),与域码同处登记。 */
export const CLASSROOM_ERROR_STATUS: Record<
  typeof CLASSROOM_CODE_NAME_DUPLICATE,
  number
> = {
  [CLASSROOM_CODE_NAME_DUPLICATE]: 409,
};
