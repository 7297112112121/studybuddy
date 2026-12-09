/**
 * 职位域错误码登记:唯一冲突的判定特征(协议错误码与约束名)与折算结果
 * 同处登记,判定处引用常量而非裸字面量。
 */

/** PG 唯一约束冲突(sqlstate 23505)。 */
export const PG_UNIQUE_VIOLATION_CODE = "23505";

/** 职位名称唯一约束名(migration 生成物)。 */
export const POSITION_NAME_UNIQUE_CONSTRAINT = "position_name_key";
